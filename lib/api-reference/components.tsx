import { asMarkdown, md } from 'fumadocs-core/server';
import { Callout as DocsCallout } from 'fumadocs-ui/components/callout';
import type { ComponentProps } from 'react';

// the default JSX form would be named after the minified function
function Callout(props: ComponentProps<typeof DocsCallout>) {
  if (asMarkdown()) return md.linePrefix('> ')`${props.title ? `**${props.title}**\n` : ''}${props.children}`;
  return <DocsCallout {...props} />;
}

export const apiComponents = { Callout };
