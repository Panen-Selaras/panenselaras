"use client";

import { usePortalState } from "../components/portal";
import { Tunggu } from "../components/mudah/Bingkai";
import { JuriMudah } from "../components/mudah/Juri";

export default function JuriPortal() {
  const portal = usePortalState("juri");
  return portal.state ? <JuriMudah portal={portal} state={portal.state} /> : <Tunggu portal={portal} />;
}
