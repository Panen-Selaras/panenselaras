"use client";

import { usePortalState } from "../components/portal";
import { Tunggu } from "../components/mudah/Bingkai";
import { PembeliMudah } from "../components/mudah/Pembeli";

export default function PembeliPortal() {
  const portal = usePortalState("pembeli");
  return portal.state ? <PembeliMudah portal={portal} state={portal.state} /> : <Tunggu portal={portal} />;
}
