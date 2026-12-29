import { publishedProjects, type Project } from './schema.ts';

// Use the catalog's publication gate and stable order, with no limit or ordinary fillers.
export function homeProjects(catalog: readonly Project[]) {
  return publishedProjects(catalog, true);
}
