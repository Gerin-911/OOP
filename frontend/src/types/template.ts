import type { DocumentType } from "./enums";

export interface TemplateSection {
  heading: string;
  placeholder?: string | null;
}

export interface Template {
  id: string;
  name: string;
  type: DocumentType;
  description?: string | null;
  sections: TemplateSection[];
  version: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListTemplatesParams {
  type?: DocumentType;
}
