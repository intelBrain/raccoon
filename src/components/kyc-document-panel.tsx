import { DocumentUploadForm } from "@/components/document-upload-form";
import { Card } from "@/components/ui";

type KycDocumentItem = {
  id: string;
  kind: string;
  filename: string;
  status: string;
  storagePath: string | null;
  createdAt: Date;
};

const LABELS: Record<string, string> = {
  identity_document: "Government-issued ID",
  passport: "Passport",
  proof_of_address: "Proof of address",
  business_registration: "Business registration",
  tax_certificate: "Tax certificate",
  representative_identity: "Representative identity",
};

export function KycDocumentPanel({
  role,
  documents,
  error,
  uploaded,
}: {
  role: "seeker" | "employer";
  documents: KycDocumentItem[];
  error?: string;
  uploaded?: boolean;
}) {
  const isSeeker = role === "seeker";
  return (
    <Card className="workspace-panel">
      <p className="eyebrow-label">ACCOUNT TRUST</p>
      <h2 className="mt-1 text-lg font-semibold">{isSeeker ? "Identity documents" : "Company verification documents"}</h2>
      <p className="mt-1 text-sm text-slate-500">
        A valid PDF, JPG, or PNG up to 10 MB is checked automatically and verifies the account. Human Resources does not have to approve it. The file stays private.
      </p>
      {uploaded ? <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Document checked. This account is verified from the file.</p> : null}
      {error ? <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      <DocumentUploadForm
        action="/api/profile/kyc-documents"
        fieldName="document"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        maxBytes={10 * 1024 * 1024}
        extensions={[".pdf", ".jpg", ".jpeg", ".png"]}
        stored={Boolean(uploaded)}
        kinds={isSeeker
          ? [
              { value: "identity_document", label: "Government-issued ID" },
              { value: "passport", label: "Passport" },
              { value: "proof_of_address", label: "Proof of address" },
            ]
          : [
              { value: "business_registration", label: "Business registration" },
              { value: "tax_certificate", label: "Tax certificate" },
              { value: "proof_of_address", label: "Proof of address" },
              { value: "representative_identity", label: "Authorized representative ID" },
            ]}
      />
      <ul className="mt-4 divide-y divide-slate-200">
        {documents.map((document) => (
          <li key={document.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
            <span className="min-w-0">
              <span className="font-medium">{LABELS[document.kind] ?? document.kind}</span>{" "}
              {document.storagePath ? (
                <a className="quiet-link" href={`/api/profile/kyc-documents/${document.id}`}>Download {document.filename}</a>
              ) : <span className="text-slate-500">{document.filename} · File unavailable</span>}
            </span>
            <span className="text-slate-500">{document.status === "accepted" ? "Checked · verified" : document.status} · {document.createdAt.toLocaleDateString()}</span>
          </li>
        ))}
        {documents.length === 0 ? <li className="py-3 text-sm text-slate-500">No documents uploaded yet.</li> : null}
      </ul>
    </Card>
  );
}
