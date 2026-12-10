import { supportingRecordSource } from "@/lib/record-supporting-source";

export function SupportingRecordSource({ primary, className }: { primary: string | null; className: string }) {
  const source = supportingRecordSource(primary);
  if (!source) return null;
  return <p><a href={source.url} target="_blank" rel="noopener noreferrer" className={className}>{source.label}</a></p>;
}
