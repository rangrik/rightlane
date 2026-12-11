<script lang="ts">
  import type { ToolHostProps } from "$session/tool-drafts.svelte";
  import LazyView from "$shared/ui/LazyView";
  import * as m from "$shared/i18n/messages";
  import ToolFrame from "../ToolFrame.svelte";

  let props: ToolHostProps = $props();

  // Reached dynamically so the feature stays out of the browser's first chunk.
  const loadComments = () =>
    import("$features/comments").then((comments) => comments.loadComments());
</script>

<ToolFrame {...props} caption={false} scrolls={false}>
  <LazyView
    loader={loadComments}
    loadingLabel={m.panel_loading()}
    failureLabel={m.panel_load_failed()}
    retryLabel={m.panel_retry()}
    >{#snippet children(Comments)}<Comments profile={props.profile} />{/snippet}</LazyView
  >
</ToolFrame>
