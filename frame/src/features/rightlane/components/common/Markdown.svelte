<script lang="ts">
  import { parse, type Block, type Inline } from "../../lib/markdown";

  let {
    text,
    onwiki,
    compact = false,
  }: {
    text: string;
    /** Opens a `[[note]]` link; without it the link is plain text. */
    onwiki?: (title: string) => void;
    compact?: boolean;
  } = $props();

  const blocks: Block[] = $derived(parse(text));
</script>

{#snippet inlines(
  parts: Inline[],
)}{#each parts as part, i (i)}{#if part.kind === "text"}{part.text}{:else if part.kind === "strong"}<strong
        >{@render inlines(part.children)}</strong
      >{:else if part.kind === "em"}<em>{@render inlines(part.children)}</em
      >{:else if part.kind === "code"}<code>{part.text}</code>{:else if part.kind === "link"}<a
        href={part.href}
        target="_blank"
        rel="noreferrer">{@render inlines(part.children)}</a
      >{:else if part.kind === "wiki"}{#if onwiki}<button
          type="button"
          class="wiki"
          onclick={() => onwiki(part.title)}>{part.title}</button
        >{:else}<span class="wiki">{part.title}</span>{/if}{/if}{/each}{/snippet}

<div class="md" class:compact>
  {#each blocks as block, i (i)}
    {#if block.kind === "paragraph"}
      <p>{@render inlines(block.children)}</p>
    {:else if block.kind === "heading"}
      {#if block.level === 1}<h1>{@render inlines(block.children)}</h1>
      {:else}<h2>{@render inlines(block.children)}</h2>{/if}
    {:else if block.kind === "list"}
      {#if block.ordered}
        <ol>
          {#each block.items as item, j (j)}<li>{@render inlines(item)}</li>{/each}
        </ol>
      {:else}
        <ul>
          {#each block.items as item, j (j)}<li>{@render inlines(item)}</li>{/each}
        </ul>
      {/if}
    {:else if block.kind === "quote"}
      <blockquote>{@render inlines(block.children)}</blockquote>
    {:else if block.kind === "table"}
      <div class="table">
        <table>
          <thead>
            <tr
              >{#each block.head as cell, j (j)}<th>{@render inlines(cell)}</th>{/each}</tr
            >
          </thead>
          <tbody>
            {#each block.rows as row, r (r)}
              <tr
                >{#each row as cell, j (j)}<td>{@render inlines(cell)}</td>{/each}</tr
              >
            {/each}
          </tbody>
        </table>
      </div>
    {:else if block.kind === "code"}
      <pre><code>{block.text}</code></pre>
    {:else if block.kind === "meta"}
      <pre class="meta">{block.text}</pre>
    {/if}
  {/each}
</div>

<style>
  .md {
    color: var(--color-text);
    font-size: var(--text-body);
    line-height: 1.55;
    overflow-wrap: anywhere;
  }

  .md > :first-child {
    margin-block-start: 0;
  }

  .md > :last-child {
    margin-block-end: 0;
  }

  p,
  ul,
  ol,
  blockquote,
  pre,
  .table {
    margin-block: 0 8px;
  }

  ul,
  ol {
    padding-inline-start: 20px;
  }

  ul {
    list-style: disc;
  }

  ol {
    list-style: decimal;
  }

  .compact p,
  .compact ul,
  .compact ol {
    margin-block-end: 6px;
  }

  li + li {
    margin-block-start: 2px;
  }

  h1 {
    margin-block: 0 12px;
    font-size: var(--text-object-title);
    font-weight: 650;
    line-height: 1.25;
  }

  h2 {
    margin-block: 16px 6px;
    font-size: var(--text-page-title);
    font-weight: 600;
  }

  blockquote {
    margin-inline: 0;
    padding-inline-start: 10px;
    border-inline-start: 2px solid var(--color-soft-lemon-edge);
    color: var(--color-label-secondary);
  }

  code {
    padding: 1px 4px;
    border-radius: 4px;
    background: var(--color-code-chip);
    font-family: var(--font-mono);
    font-size: 0.92em;
  }

  pre {
    overflow-x: auto;
    padding: 8px 10px;
    border-radius: var(--radius-inset);
    background: var(--color-fill);
    font-family: var(--font-mono);
    font-size: var(--text-label);
    white-space: pre-wrap;
  }

  pre code {
    padding: 0;
    background: none;
  }

  .meta {
    color: var(--color-muted);
  }

  .table {
    overflow-x: auto;
  }

  table {
    border-collapse: collapse;
    font-size: var(--text-label);
  }

  th,
  td {
    padding: 4px 8px;
    border-block-end: 1px solid var(--color-border);
    text-align: start;
    vertical-align: top;
  }

  th {
    color: var(--color-muted);
    font-weight: 600;
  }

  a {
    color: var(--color-term);
  }

  .wiki {
    display: inline;
    padding: 0 3px;
    border: 0;
    border-radius: 4px;
    background: var(--color-term-wash);
    color: var(--color-term);
    font: inherit;
    cursor: pointer;
  }

  span.wiki {
    cursor: default;
  }
</style>
