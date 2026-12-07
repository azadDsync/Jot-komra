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
  parseAnkiPlainText,
  stripNotionIdSuffix,
  stripYamlFrontmatter,
} from "@/lib/importers";
import { createWorkspace } from "@/lib/workspace-actions";

const { zstdCompressSync } = nodeZlib as unknown as {
  zstdCompressSync: (input: Buffer) => Buffer;
};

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
});
