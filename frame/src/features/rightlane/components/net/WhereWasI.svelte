<script lang="ts">
  import type { Resume } from "$domain/rightlane";
  import Button from "$shared/ui/Button";
  import Icon from "$shared/ui/Icon";
  import { ArrowRight01Icon, Route01Icon } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";
  import { ago, span } from "../../lib/time";
  import LaneChip from "../common/LaneChip.svelte";

  let {
    resume,
    away,
    onpickup,
    ondismiss,
  }: {
    resume: Resume;
    /** How long the person was away, when they came back after a break. */
    away?: number;
    onpickup: () => void;
    ondismiss: () => void;
  } = $props();

  const { store } = useRightLane();
  const lane = $derived(store.laneOf(resume.lane));
</script>

<div class="card" role="region" aria-label="Where was I">
  <header>
    <Icon icon={Route01Icon} size={16} />
    <h2>{away ? `Welcome back. You were away ${span(away)}.` : "Where you left off"}</h2>
    {#if lane}<LaneChip {lane} />{/if}
  </header>

  <dl>
    <div>
      <dt>Last thing you did</dt>
      <dd>{resume.last} <span class="when">· {ago(resume.lastAt, store.now())}</span></dd>
    </div>
    <div class="next">
      <dt>Next step</dt>
      <dd>{resume.next}</dd>
    </div>
    {#if resume.open.length}
      <div>
        <dt>Still open</dt>
        <dd>{resume.open.join(" · ")}</dd>
      </div>
    {/if}
  </dl>

  <footer>
    <Button variant="primary" onclick={onpickup}>
      Pick up here <Icon icon={ArrowRight01Icon} size={14} />
    </Button>
    <Button variant="ghost" onclick={ondismiss}>I'm doing something else</Button>
  </footer>
</div>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: min(520px, 100%);
    padding: 18px 20px;
    border-radius: var(--radius-panel);
    background: var(--color-raised);
    box-shadow: var(--shadow-float);
    animation: rise var(--motion-slow) var(--ease-emphasized);
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--color-label-secondary);
  }

  h2 {
    flex: 1;
    margin: 0;
    color: var(--color-text);
    font-size: var(--text-page-title);
    font-weight: 600;
  }

  dl {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
  }

  dt {
    color: var(--color-muted);
    font-size: var(--text-caption);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  dd {
    margin: 2px 0 0;
    font-size: var(--text-body);
    line-height: 1.45;
  }

  .next dd {
    padding: 8px 10px;
    border-radius: var(--radius-row);
    background: var(--color-soft-mint-wash);
    font-size: var(--text-reading);
    font-weight: 600;
  }

  .when {
    color: var(--color-muted);
  }

  footer {
    display: flex;
    gap: 8px;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .card {
      animation: none;
    }
  }
</style>
