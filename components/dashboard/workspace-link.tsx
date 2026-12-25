"use client";

import Link from "next/link";
import type {ComponentProps} from "react";

// Workspace views are client state. Keep real route changes in the Next router.
export default function WorkspaceLink({onClick, ...props}:ComponentProps<typeof Link>) {
  // These views already share a client shell, so prefetching another server
  // render adds work without helping the local view switch.
  const workspaceView=typeof props.href==="string"&&/\/workspace(?:\?|$)/.test(props.href);
  return <Link {...props} prefetch={workspaceView?false:props.prefetch} onClick={event=>{
    onClick?.(event);
    if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (props.target && props.target!=="_self") || event.currentTarget.hasAttribute("download")) return;
    const next=new URL(event.currentTarget.href,window.location.href);
    if(next.origin!==window.location.origin || next.pathname!==window.location.pathname || !next.pathname.endsWith("/workspace")) return;
    event.preventDefault();
    if(next.href!==window.location.href) window.history.pushState(null,"",next);
    window.dispatchEvent(new Event("pollybase:workspace-tab"));
    if(props.scroll!==false) window.scrollTo({top:0,behavior:"instant"});
  }}/>;
}
