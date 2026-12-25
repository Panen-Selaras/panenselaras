"use client";

import { usePortalState } from "../components/portal";
import { Tunggu } from "../components/mudah/Bingkai";
import { PetaniMudah } from "../components/mudah/Petani";

export default function PetaniPortal() {
  const portal = usePortalState("petani");
  const { state } = portal;
  const petani = state?.farmers.find((f) => f.id === state.user.farmerId);
  return state && petani ? <PetaniMudah portal={portal} state={state} petani={petani} /> : <Tunggu portal={portal} />;
}
