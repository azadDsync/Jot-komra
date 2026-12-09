import "fake-indexeddb/auto";
import * as nodeZlib from "node:zlib";
import JSZip from "jszip";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { serializeFlashcardsToCsv } from "@/lib/exporters";
import {
  csvToMarkdownTable,
  formatAnkiFields,
  importAnkiFiles,
  parseAnkiMediaManifestBytes,
  parseAnkiPlainText,
  stripNotionIdSuffix,
  stripYamlFrontmatter,
} from "@/lib/importers";
import { createWorkspace } from "@/lib/workspace-actions";

const { zstdCompressSync } = nodeZlib as unknown as {
  zstdCompressSync: (input: Buffer) => Buffer;
};

function encodeVarint(n: number): number[] {
  const out: number[] = [];
  let v = n >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return out;
}

function protoLenDelim(fieldNumber: number, payload: Uint8Array | string): Buffer {
  const bytes =
    typeof payload === "string" ? Buffer.from(payload, "utf-8") : Buffer.from(payload);
  const tag = (fieldNumber << 3) | 2;
  return Buffer.concat([
    Buffer.from(encodeVarint(tag)),
    Buffer.from(encodeVarint(bytes.length)),
    bytes,
  ]);
}

function buildModernMediaProto(names: string[]): Buffer {
  const entryChunks = names.map((name) =>
    protoLenDelim(1, protoLenDelim(1, name)),
  );
  return Buffer.concat(entryChunks);
}

const TINY_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const TINY_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

describe("importers and exporters", () => {
  beforeEach(async () => {
    await db.transaction(
      "rw",
      [db.workspaces, db.items, db.flashcards, db.preferences],
      async () => {
        await Promise.all([
          db.workspaces.clear(),
          db.items.clear(),
          db.flashcards.clear(),
          db.preferences.clear(),
        ]);
      },
    );
  });

  it("handles Notion suffixes, YAML frontmatter, and CSV markdown tables", () => {
    expect(
      stripNotionIdSuffix("Study Notes 0123456789abcdef0123456789abcdef"),
    ).toBe("Study Notes");
    expect(
      stripYamlFrontmatter("---\ntitle: Hello\ntags: [a]\n---\n# Body"),
    ).toBe("# Body");
    expect(csvToMarkdownTable("Term,Meaning\nFSRS,Scheduler")).toContain(
      "| Term | Meaning |\n| --- | --- |\n| FSRS | Scheduler |",
    );
  });

  it("parses Anki plain text & CSV round-trip exports", () => {
    const csv = serializeFlashcardsToCsv([
      { front: "What is ATP?", back: "Cellular energy currency, primary" },
      { front: "Line 1\nLine 2", back: 'Quoted "value"' },
    ]);

    const parsed = parseAnkiPlainText(csv, "Biochem");
    expect(parsed.deckName).toBe("Biochem");
    expect(parsed.cards).toHaveLength(2);
    expect(parsed.cards[0]).toEqual({
      front: "What is ATP?",
      back: "Cellular energy currency, primary",
    });
    expect(parsed.cards[1].back).toBe('Quoted "value"');

    const withHeaders = parseAnkiPlainText(
      "#separator:tab\n#deck:Neuroscience\nAxon\tConducts impulses",
      "Fallback",
    );
    expect(withHeaders.deckName).toBe("Neuroscience");
    expect(withHeaders.cards).toEqual([
      { front: "Axon", back: "Conducts impulses" },
    ]);
  });

  it("isolates individual Anki cloze deletions and reversed templates", () => {
    const rawCloze =
      "The {{c1::mitochondria::organelle}} produces {{c2::ATP}}.\x1fBio fact";
    const c1 = formatAnkiFields(rawCloze, 0);
    const c2 = formatAnkiFields(rawCloze, 1);

    expect(c1?.front).toBe("The [organelle] produces ATP.");
    expect(c1?.back).toContain("The mitochondria produces ATP.");
    expect(c1?.back).toContain("Bio fact");

    expect(c2?.front).toBe("The mitochondria produces [...].");
    expect(c2?.back).toContain("The mitochondria produces ATP.");

    const rawBasic = "Bonjour\x1fHello";
    expect(formatAnkiFields(rawBasic, 0)).toEqual({
      front: "Bonjour",
      back: "Hello",
    });
    expect(formatAnkiFields(rawBasic, 1)).toEqual({
      front: "Hello",
      back: "Bonjour",
    });
  });

  it("imports modern Zstd-compressed collection.anki21b .apkg packages with multi-cloze & subdecks", async () => {
    const SQL = await initSqlJs();
    const sqlite = new SQL.Database();
    sqlite.run(`
      CREATE TABLE decks (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE notes (id INTEGER PRIMARY KEY, flds TEXT NOT NULL);
      CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER NOT NULL, did INTEGER NOT NULL, ord INTEGER NOT NULL);
      INSERT INTO decks (id, name) VALUES (10, 'Medicine\x1fCardiology');
      INSERT INTO notes (id, flds) VALUES (100, 'Normal HR is {{c1::60-100}} {{c2::bpm}}.\x1fAdult resting');
      INSERT INTO cards (id, nid, did, ord) VALUES (1, 100, 10, 0), (2, 100, 10, 1);
    `);
    const dbBytes = sqlite.export();
    sqlite.close();

    const compressed = zstdCompressSync(Buffer.from(dbBytes));
    const zip = new JSZip();
    zip.file("collection.anki21b", compressed);
    const apkgBuffer = await zip.generateAsync({ type: "arraybuffer" });
    const file = new File([apkgBuffer], "modern-anki.apkg", {
      type: "application/zip",
    });

    const ws = await createWorkspace("Test Workspace");
    const summary = await importAnkiFiles(ws.id, [file]);

    expect(summary.cardsCount).toBe(2);
    const decks = await db.items
      .where("workspaceId")
      .equals(ws.id)
      .filter((i) => i.type === "deck")
      .toArray();
    expect(decks).toHaveLength(1);
    expect(decks[0].title).toBe("Medicine :: Cardiology");

    const cards = (
      await db.flashcards.where("deckId").equals(decks[0].id).toArray()
    ).sort((a, b) => a.createdAt - b.createdAt);
    expect(cards.map((c) => c.front)).toEqual([
      "Normal HR is [...] bpm.",
      "Normal HR is 60-100 [...].",
    ]);
  });

  it("imports images attached to legacy .apkg cards (including image-only fronts and URL-encoded names)", async () => {
    const SQL = await initSqlJs();
    const sqlite = new SQL.Database();
    sqlite.run(`
      CREATE TABLE col (decks TEXT NOT NULL, models TEXT NOT NULL);
      CREATE TABLE notes (id INTEGER PRIMARY KEY, mid INTEGER NOT NULL, flds TEXT NOT NULL);
      CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER NOT NULL, did INTEGER NOT NULL, ord INTEGER NOT NULL);
      INSERT INTO col (decks, models) VALUES (
        '{"1":{"name":"Visual Biology"}}',
        '{"101":{"type":0,"flds":[{"name":"Front","ord":0},{"name":"Back","ord":1}],"tmpls":[{"ord":0,"qfmt":"{{Front}}","afmt":"{{FrontSide}}<hr id=answer>{{Back}}"}]}}'
      );
      INSERT INTO notes (id, mid, flds) VALUES
        (1, 101, '<img src="cell_diagram.png">\x1fEukaryotic cell <img src="mito%20pic.jpg">'),
        (2, 101, 'Identify this\x1fAnswer <img src="data:image/png;base64,QUJDRA==">');
      INSERT INTO cards (id, nid, did, ord) VALUES (1, 1, 1, 0), (2, 2, 1, 0);
    `);
    const dbBytes = sqlite.export();
    sqlite.close();

    const zip = new JSZip();
    zip.file("collection.anki21", Buffer.from(dbBytes));
    zip.file(
      "media",
      JSON.stringify({ "0": "cell_diagram.png", "1": "mito pic.jpg" }),
    );
    zip.file("0", TINY_PNG);
    zip.file("1", TINY_JPEG);

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const file = new File([buf], "visual-bio.apkg", { type: "application/zip" });

    const ws = await createWorkspace("Bio WS");
    const summary = await importAnkiFiles(ws.id, [file]);

    expect(summary.cardsCount).toBe(2);
    const cards = (await db.flashcards.toArray()).sort(
      (a, b) => a.createdAt - b.createdAt,
    );
    expect(cards[0].front).toBe("");
    expect(cards[0].frontImages).toHaveLength(1);
    expect(cards[0].frontImages?.[0]?.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(cards[0].back).toBe("Eukaryotic cell");
    expect(cards[0].backImages).toHaveLength(1);
    expect(cards[0].backImages?.[0]?.dataUrl).toMatch(/^data:image\/jpeg;base64,/);

    expect(cards[1].backImages?.[0]?.dataUrl).toBe("data:image/png;base64,QUJDRA==");
  });

  it("imports modern Zstd protobuf media manifests, Zstd images, templates, and Anki image occlusion", async () => {
    const manifestBytes = buildModernMediaProto(["organelle.png", "heart.jpg"]);
    const manifestMap = parseAnkiMediaManifestBytes(manifestBytes);
    expect(manifestMap.get("organelle.png")).toBe("0");
    expect(manifestMap.get("heart.jpg")).toBe("1");

    const tmplConfig = Buffer.concat([
      protoLenDelim(1, "{{Prompt}}<br>{{Photo}}"),
      protoLenDelim(2, "{{FrontSide}}<hr id=answer>{{Answer}}"),
    ]);

    const SQL = await initSqlJs();
    const sqlite = new SQL.Database();
    sqlite.run(`
      CREATE TABLE decks (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE notetypes (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE fields (ntid INTEGER NOT NULL, ord INTEGER NOT NULL, name TEXT NOT NULL);
      CREATE TABLE templates (ntid INTEGER NOT NULL, ord INTEGER NOT NULL, config BLOB NOT NULL);
      CREATE TABLE notes (id INTEGER PRIMARY KEY, mid INTEGER NOT NULL, flds TEXT NOT NULL);
      CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER NOT NULL, did INTEGER NOT NULL, ord INTEGER NOT NULL);
      INSERT INTO decks (id, name) VALUES (5, 'Anatomy Deck');
      INSERT INTO notetypes (id, name) VALUES (200, 'Photo Card'), (201, 'Image Occlusion');
      INSERT INTO fields (ntid, ord, name) VALUES
        (200, 0, 'Prompt'), (200, 1, 'Photo'), (200, 2, 'Answer'),
        (201, 0, 'Occlusion'), (201, 1, 'Image'), (201, 2, 'Header');
      INSERT INTO notes (id, mid, flds) VALUES
        (500, 200, 'Which organelle?\x1f<img src="organelle.png">\x1fGolgi apparatus'),
        (501, 201, '{{c1::image-occlusion:rect:left=.15:top=.25:width=.3:height=.12:oi=1}}\x1f<img src="heart.jpg">\x1fHeart Chambers');
      INSERT INTO cards (id, nid, did, ord) VALUES (10, 500, 5, 0), (11, 501, 5, 0);
    `);
    sqlite.run(
      "INSERT INTO templates (ntid, ord, config) VALUES (200, 0, ?)",
      [new Uint8Array(tmplConfig)],
    );
    const dbBytes = sqlite.export();
    sqlite.close();

    const zip = new JSZip();
    zip.file("collection.anki21b", zstdCompressSync(Buffer.from(dbBytes)));
    zip.file("media", zstdCompressSync(manifestBytes));
    zip.file("0", zstdCompressSync(TINY_PNG));
    zip.file("1", zstdCompressSync(TINY_JPEG));

    const buf = await zip.generateAsync({ type: "arraybuffer" });
    const file = new File([buf], "modern-media.apkg", { type: "application/zip" });

    const ws = await createWorkspace("Anatomy WS");
    const summary = await importAnkiFiles(ws.id, [file]);

    expect(summary.cardsCount).toBe(2);
    const cards = (await db.flashcards.toArray()).sort(
      (a, b) => a.createdAt - b.createdAt,
    );

    expect(cards[0].front).toBe("Which organelle?");
    expect(cards[0].frontImages).toHaveLength(1);
    expect(cards[0].frontImages?.[0]?.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(cards[0].back).toBe("Golgi apparatus");

    expect(cards[1].kind).toBe("image-occlusion");
    expect(cards[1].occlusion?.imageDataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(cards[1].occlusion?.boxes).toHaveLength(1);
    expect(cards[1].occlusion?.boxes[0]).toMatchObject({
      x: 0.15,
      y: 0.25,
      w: 0.3,
      h: 0.12,
    });
  });
});
