"use client";

import dynamic from "next/dynamic";
import { KomraLoadingScreen } from "./KomraLogo";

const KomraWorkspace = dynamic(
  () => import("./KomraWorkspace").then((mod) => mod.KomraWorkspace),
  {
    ssr: false,
    loading: () => <KomraLoadingScreen />,
  },
);

export function KomraClientEntry() {
  return <KomraWorkspace />;
}
