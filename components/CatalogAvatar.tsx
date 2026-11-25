"use client";

import { MemberAvatar } from "./MemberAvatar";
import { useAvatarUrl } from "./useAvatarUrl";

export function CatalogAvatar({ name, path }: { name: string; path: string | null }) {
  const photo = useAvatarUrl(path);
  return <MemberAvatar name={name} photo={photo}/>;
}
