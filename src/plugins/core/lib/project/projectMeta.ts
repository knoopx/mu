import { detectLanguage, detectLicense } from "adwaita-gpuix";

export interface ProjectMeta {
  language: string | null;
  license: string | null;
}

export function readProjectMeta(root: string): ProjectMeta {
  return {
    language: detectLanguage(root),
    license: detectLicense(root),
  };
}
