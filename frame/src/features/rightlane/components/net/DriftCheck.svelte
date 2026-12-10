<script lang="ts">
  import Button from "$shared/ui/Button";
  import Icon from "$shared/ui/Icon";
  import { Route01Icon } from "@hugeicons/core-free-icons";
  import { useRightLane } from "../../lib/context";

  let {
    pageTitle,
    onback,
    onallow,
  }: {
    pageTitle: string;
    /** Back to the lane's last page. */
    onback: () => void;
    /** Stay here for a while; the check stays quiet until then. */
    onallow: (minutes: number) => void;
  } = $props();

  const { store } = useRightLane();
  const lane = $derived(store.currentLane);
</script>

<div class="drift" role="status">
  <Icon icon={Route01Icon} size={16} />
  <p>
    <strong>Quick check.</strong> “{pageTitle}” doesn't look like {lane?.name ?? "your lane"}. Meant
    to be here?
  </p>
  <div class="actions">
    <Button variant="primary" onclick={onback}>Back to {lane?.name ?? "work"}</Button>
    <Button onclick={() => onallow(10)}>Yes, 10 minutes</Button>
  </div>
</div>

<style>
  .drift {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 10px 12px 10px 14px;
    border-radius: var(--radius-card);
    background: var(--color-soft-sky-wash);
    box-shadow: inset 0 0 0 1px var(--color-soft-sky-edge);
    color: var(--color-soft-sky-ink);
  }

  p {
    flex: 1 1 240px;
    margin: 0;
    color: var(--color-text);
    font-size: var(--text-body);
    line-height: 1.45;
  }

  .actions {
    display: flex;
    gap: 6px;
  }
</style>
