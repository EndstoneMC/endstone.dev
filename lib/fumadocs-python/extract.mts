import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { remarkGfm } from 'fumadocs-core/mdx-plugins/remark-gfm';
import type { RootContent } from 'mdast';
import { remark } from 'remark';
import { callout } from '../api-reference/jsx.mts';
import type { Api } from '../api-reference/types.ts';

type Section =
  | { kind: 'text'; value: string }
  | { kind: 'admonition'; title: string; value: { annotation: string; description: string } };

// `parser` and `blocks` are adapted from fumadocs-python, packages/python/src/build.ts,
// Copyright (c) 2023 Fuma, under the MIT License in ../../THIRD_PARTY_NOTICES.md
const parser = remark()
  .use(remarkGfm)
  .use(function () {
    // docstrings are not HTML, keep `<` as text
    (this.data().micromarkExtensions ??= []).push({ disable: { null: ['htmlFlow', 'htmlText'] } });
  });

const markdown = (text: string) => parser.parse(text).children;

function blocks(section: Section): RootContent[] {
  switch (section.kind) {
    case 'text':
      return markdown(section.value);
    case 'admonition': {
      const { annotation, description } = section.value;
      return [callout(annotation, markdown(description), section.title)];
    }
    default:
      throw new Error(`fumadocs-python: the extractor does not handle a ${(section as Section).kind} section`);
  }
}

/** The pages of the package `name` in the folder `searchPath`. */
export function extract(searchPath: string, name: string): Api {
  const script = join(import.meta.dirname, 'extract.py');
  const output = execFileSync('uv', ['run', '--locked', '--script', script, searchPath, name], {
    encoding: 'utf8',
    maxBuffer: Infinity,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return JSON.parse(output, (_, value) => {
    if (!value?.docstring) return value;
    const { docstring, ...rest } = value;
    return { ...rest, description: docstring.flatMap(blocks) };
  });
}
