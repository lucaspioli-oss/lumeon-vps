"use client";

import Link from "next/link";
import { Fragment } from "react";
import { tokenizeMentions } from "@/lib/mentions";

interface Props {
  content: string;
  className?: string;
  /** Cor da menção (default: cor do tema da comunidade) */
  mentionColor?: string;
}

/**
 * Renderiza o texto de um comentário/post transformando @username em links
 * para o perfil. Preserva quebras de linha.
 */
export function CommentContent({ content, className, mentionColor }: Props) {
  const tokens = tokenizeMentions(content);
  return (
    <p className={className}>
      {tokens.map((tok, i) => {
        if (tok.type === "mention") {
          return (
            <Link
              key={i}
              href={`/u/${tok.username}`}
              className="font-semibold hover:underline"
              style={{ color: mentionColor ?? "var(--primary-400, #a78bfa)" }}
              onClick={(e) => e.stopPropagation()}
            >
              @{tok.username}
            </Link>
          );
        }
        return <Fragment key={i}>{tok.value}</Fragment>;
      })}
    </p>
  );
}
