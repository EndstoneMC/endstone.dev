import { cn } from 'cn';
import { createHighlights } from 'fumadocs-core/highlight/highlights';
import Link from 'fumadocs-core/link';
import { asMarkdown, md } from 'fumadocs-core/server';
import { toJsx } from 'fumadocs-core/utils/hast-to-jsx';
import { Callout as DocsCallout } from 'fumadocs-ui/components/callout';
import type { Element, ElementContent, Root } from 'hast';
import type { ComponentProps, ReactNode } from 'react';

const badge = 'rounded-md border bg-fd-secondary px-1.5 py-0.5 text-xs font-medium text-fd-primary';
const signature = 'not-prose whitespace-pre-wrap text-xs text-fd-muted-foreground';
const highlights = createHighlights();

// `links` pairs type names with their pages, as in "Actor=/a Player=/b"
async function Code({ code, links = '', className }: { code: string; links?: string; className?: string }) {
  await highlights.loadLanguage?.('cpp');
  const tree = highlights.codeToHast(code, { lang: 'cpp' }) as Root;
  linkNames(tree, new Map(links.split(' ').map((pair) => pair.split('=') as [string, string])));
  return toJsx(tree, {
    components: {
      a: Link,
      pre: (props) => <span {...props} className={cn(className, props.className)} />,
    },
  });
}

function linkNames(node: Root | Element, pages: Map<string, string>) {
  node.children = node.children.flatMap((child): ElementContent[] => {
    if (child.type === 'element') linkNames(child, pages);
    if (child.type !== 'text') return [child as ElementContent];
    return child.value.split(/(\w+)/).map((value): ElementContent => {
      const text = { type: 'text' as const, value };
      const href = pages.get(value);
      if (!href) return text;
      return { type: 'element', tagName: 'a', properties: { href, className: ['underline'] }, children: [text] };
    });
  });
}

const fence = (code: string) => `\`\`\`cpp\n${code}\n\`\`\``;

// the default JSX form would be named after the minified function
function Callout(props: ComponentProps<typeof DocsCallout>) {
  if (asMarkdown()) return md.linePrefix('> ')`${props.title ? `**${props.title}**\n` : ''}${props.children}`;
  return <DocsCallout {...props} />;
}

interface Props {
  name: string;
  type?: string;
  value?: string;
  links?: string;
  children?: ReactNode;
}

function CppFunction(props: Props & { id: string; type: string; kind: string }) {
  if (asMarkdown()) return md`### ${props.name}\n\n${fence(props.type)}\n\n${props.children}\n\n`;
  return (
    <figure id={props.id} className="my-6 scroll-m-28 rounded-lg border bg-fd-card p-3 text-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2 font-mono">
        <code className={badge}>{props.kind}</code>
        {props.name}
        <Code code={props.type} links={props.links} className={`basis-full ${signature}`} />
      </div>
      <div className="prose-no-margin text-fd-muted-foreground">{props.children}</div>
    </figure>
  );
}

function CppAttributes({ children }: { children?: ReactNode }) {
  if (asMarkdown()) return md`${children}`;
  return <figure className="my-6 divide-y rounded-lg border bg-fd-card text-sm">{children}</figure>;
}

function CppAttribute(props: Props & { id: string; kind: string }) {
  if (asMarkdown()) {
    const value = props.value ? ` = ${props.value}` : '';
    const declaration = {
      alias: `using ${props.name} ${props.type};`,
      variable: `${props.type} ${props.name}${value};`,
      enumerator: `${props.name}${value}`,
    }[props.kind as 'alias'];
    return md`### ${props.name}\n\n${fence(declaration)}\n\n${props.children}\n\n`;
  }
  return (
    <div id={props.id} className="scroll-m-28 p-3">
      <div className="flex flex-wrap items-center gap-2 font-mono">
        <code className={badge}>{props.kind}</code>
        {props.name}
        {props.type && <Code code={props.type} links={props.links} className={signature} />}
      </div>
      <div className="prose-no-margin mt-2 text-fd-muted-foreground empty:hidden">
        {props.value && <Code code={`= ${props.value}`} className={signature} />}
        {props.children}
      </div>
    </div>
  );
}

function CppParameter(props: Props) {
  if (asMarkdown()) {
    const type = props.type ? ` \`${props.type}\`` : '';
    const value = props.value ? `, default \`${props.value}\`` : '';
    return md`**Parameter** \`${props.name}\`${type}${value}\n\n${props.children}\n\n`;
  }
  return (
    <div className="border bg-fd-secondary p-3 text-sm first:rounded-t-lg last:rounded-b-lg">
      <div className="flex flex-wrap items-center gap-2 font-mono text-fd-foreground">
        <code className={badge}>param</code>
        {props.name}
        {props.type && <Code code={props.type} links={props.links} className={`ms-auto ${signature}`} />}
      </div>
      <div className="prose-no-margin mt-4 text-fd-muted-foreground empty:hidden">
        {props.value && <Code code={`= ${props.value}`} className={signature} />}
        {props.children}
      </div>
    </div>
  );
}

function CppReturn({ type, links, children }: { type: string; links?: string; children?: ReactNode }) {
  if (asMarkdown()) return md`**Returns** \`${type}\`\n\n${children}\n\n`;
  return (
    <div className="mt-2 rounded-lg border bg-fd-secondary p-3">
      <div className="not-prose flex flex-wrap gap-2">
        <p className="me-auto font-medium">Returns</p>
        <Code code={type} links={links} className="whitespace-pre-wrap text-xs" />
      </div>
      {children}
    </div>
  );
}

export const cppComponents = { Callout, CppFunction, CppAttributes, CppAttribute, CppParameter, CppReturn };
