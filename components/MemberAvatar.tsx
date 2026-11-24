export function MemberAvatar({ name, photo }: { name: string; photo?: string | null }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("");
  return <span className="member-avatar" aria-hidden="true">
    {photo ? <img src={photo} alt=""/> : initials}
  </span>;
}
