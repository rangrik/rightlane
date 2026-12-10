<script lang="ts">
  import type { Snippet } from "svelte";
  import IconButton from "$shared/ui/IconButton";
  import { Cancel01Icon } from "@hugeicons/core-free-icons";

  let {
    title,
    onclose,
    children,
    footer,
    wide = false,
  }: {
    title: string;
    onclose: () => void;
    children: Snippet;
    footer?: Snippet;
    wide?: boolean;
  } = $props();

  const id = $props.id();
  let dialog: HTMLDivElement | undefined = $state();
  let before: Element | null = null;

  $effect(() => {
    before = document.activeElement;
    const first = dialog?.querySelector<HTMLElement>(
      "[data-autofocus], textarea, input, button:not([data-close])",
    );
    first?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  });

  function keydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onclose();
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="scrim" role="presentation" onclick={onclose}></div>
<div
  class="sheet"
  class:wide
  role="dialog"
  aria-modal="true"
  aria-labelledby="{id}-title"
  tabindex="-1"
  bind:this={dialog}
>
  <header>
    <h2 id="{id}-title">{title}</h2>
    <span data-close><IconButton icon={Cancel01Icon} label="Close" onclick={onclose} /></span>
  </header>
  <div class="body">{@render children()}</div>
  {#if footer}<footer>{@render footer()}</footer>{/if}
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: color-mix(in srgb, var(--color-canvas) 55%, transparent);
  }

  .sheet {
    position: fixed;
    inset-block-start: 12vh;
    inset-inline-start: 50%;
    z-index: 41;
    display: flex;
    flex-direction: column;
    width: min(440px, calc(100vw - 32px));
    max-height: 76vh;
    border-radius: var(--radius-panel);
    background: var(--color-raised);
    box-shadow: var(--shadow-overlay);
    translate: -50% 0;
    animation: rise var(--motion-base) var(--ease-out);
  }

  .sheet.wide {
    width: min(620px, calc(100vw - 32px));
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 12px 4px 20px;
  }

  h2 {
    margin: 0;
    font-size: var(--text-page-title);
    font-weight: 600;
  }

  .body {
    overflow: auto;
    padding: 8px 20px 16px;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
    padding: 12px 20px 16px;
    border-block-start: 1px solid var(--color-border);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      animation: none;
    }
  }
</style>
