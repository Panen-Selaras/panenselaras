"use client";

import { usePortalState } from "../components/portal";
import { Tunggu } from "../components/mudah/Bingkai";
import { KetuaMudah } from "../components/mudah/Ketua";

export default function KetuaPortal() {
  const portal = usePortalState("ketua");
  return portal.state ? <KetuaMudah portal={portal} state={portal.state} /> : <Tunggu portal={portal} />;
}
