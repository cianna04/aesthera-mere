/** Synthetic evidence exists only in isolated tests, never in the database workflow. */
export type ConsentEvidence = {
  target_kind: "result" | "testimonial";
  target_id: string;
  content_hash: string;
  document_path: string;
  status: "pending" | "verified" | "revoked";
  website_use: boolean;
  is_test_only?: boolean;
};

export function hasVerifiedWebsiteConsent(
  records: ConsentEvidence[], kind: "result" | "testimonial", targetId: string, currentHash: string | null,
) {
  if (!currentHash) return false;
  return records.some((record) => record.target_kind === kind && record.target_id === targetId &&
    record.content_hash === currentHash && record.document_path.length > 0 &&
    record.status === "verified" && record.website_use && record.is_test_only !== true);
}
