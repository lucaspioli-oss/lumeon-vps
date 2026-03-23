"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UsernamePromptModal } from "@/components/social/username-prompt-modal";

interface Props {
  hasUsername: boolean;
}

export function ProfileUsernameGuard({ hasUsername }: Props) {
  const [showPrompt, setShowPrompt] = useState(!hasUsername);
  const router = useRouter();

  return (
    <UsernamePromptModal
      isOpen={showPrompt}
      onComplete={() => {
        setShowPrompt(false);
        router.refresh();
      }}
    />
  );
}
