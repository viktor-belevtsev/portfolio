import { describe, expect, it } from 'vitest';
import { homeProjects } from '../../src/lib/content/home';
import type { Project } from '../../src/lib/content/schema';

function project(
  slug: string,
  order: number,
  featured = false,
  status: Project['status'] = 'published',
): Project {
  const copy = { title: slug, summary: 'Test only' };
  return {
    id: slug,
    slug,
    order,
    featured,
    status,
    stack: [],
    links: [],
    translations: {
      en: { ...copy, bodyPath: slug + '/en.mdx' },
      ru: { ...copy, bodyPath: slug + '/ru.mdx' },
    },
  };
}

describe('homepage project selection', () => {
  it('leaves an empty or draft-only catalog empty', () => {
    expect(homeProjects([])).toEqual([]);
    expect(homeProjects([project('hidden', 1, true, 'draft')])).toEqual([]);
  });
  it('never repeats a single published project', () => {
    const single = project('only', 1, true);
    expect(homeProjects([single, project('pending', 0, true, 'draft')])).toEqual([single]);
  });
  it('excludes ordinary publications even when they precede the only featured project', () => {
    const list = [
      project('z', 0),
      project('a', 0),
      project('lead', 3, true),
      project('draft', 0, true, 'draft'),
    ];
    expect(homeProjects(Object.freeze(list)).map((item) => item.slug)).toEqual(['lead']);
    expect(homeProjects([project('ordinary', 0)])).toEqual([]);
  });
  it('keeps every featured publication in order with the slug breaking ties', () => {
    expect(
      homeProjects([project('z', 1, true), project('b', 0, true), project('a', 1, true)]).map(
        (item) => item.slug,
      ),
    ).toEqual(['b', 'a', 'z']);
  });
});
