type Person = { id: string; fullName: string };

function nameSlug(name: string) {
  return name.normalize("NFKC").trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}

export function workspaceProfilePath(id: string, name?: string, people: readonly Person[] = []) {
  const slug = nameSlug(name ?? "");
  const ambiguous = people.some((person) => person.id !== id && nameSlug(person.fullName) === slug);
  const segment = slug ? `~${slug}${ambiguous ? `--${id}` : ""}` : id;
  return `/supervision/users/${encodeURIComponent(segment)}`;
}

export function resolveWorkspaceProfileId(segment: string, people: readonly Person[]) {
  const [slug, id] = segment.slice(1).split("--");
  const matches = people.filter((person) => nameSlug(person.fullName) === slug && (!id || person.id === id));
  return matches.length === 1 ? matches[0]?.id : undefined;
}
