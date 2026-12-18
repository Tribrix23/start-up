import { termsDocument } from "./terms";
import { privacyDocument } from "./privacy";

export const legalDocuments = {
  terms: termsDocument,
  privacy: privacyDocument,
} as const;
