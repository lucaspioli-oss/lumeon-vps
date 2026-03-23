"use client";
import { GiftModal } from "@/components/gift/gift-modal";
import type { GiftItem } from "@/components/gift/gift-modal";

// Excluídos: room_template_v1 (Quarto Adolescente) e char_mark — Ricardo já possui
const ROOMS: GiftItem[] = [
  { id: "room_template_v2", name: "Studio DJ",     rarity: "rare",      type: "room", thumbnailUrl: "https://lumeonapp.com/rooms/previews/catalog_room_v2.png" },
  { id: "room_template_v7", name: "Sala Zen",      rarity: "rare",      type: "room", thumbnailUrl: "https://lumeonapp.com/rooms/previews/room_template_v7.png" },
  { id: "room_template_v4", name: "Retro Lounge",  rarity: "legendary", type: "room", thumbnailUrl: "https://lumeonapp.com/rooms/previews/room_template_v4.png" },
  { id: "room_template_v6", name: "Quarto Gamer",  rarity: "legendary", type: "room", thumbnailUrl: "https://lumeonapp.com/rooms/previews/room_template_v6.png" },
];

const CHARACTERS: GiftItem[] = [
  { id: "char_daniel",    name: "Daniel",    rarity: "common",    type: "character", thumbnailUrl: "/rooms/previews/characters/anim_character_men_02.mp4" },
  { id: "char_elizabeth", name: "Elizabeth", rarity: "common",    type: "character", thumbnailUrl: "/rooms/previews/characters/anim_character_girl_01.mp4" },
  { id: "char_omniman",   name: "Omni Man",  rarity: "legendary", type: "character", thumbnailUrl: "/rooms/previews/characters/anim_character_omniman_05.mp4?v=3" },
  { id: "char_daredevil", name: "Daredevil", rarity: "legendary", type: "character", thumbnailUrl: "/rooms/previews/characters/anim_character_daredevil_09.mp4" },
  { id: "char_wolverine", name: "Wolverine", rarity: "legendary", type: "character", thumbnailUrl: "/rooms/renders/wolverine_test_v5.png" },
];

export default function GiftPreviewPage() {
  return (
    <div className="min-h-screen bg-zinc-950">
      <GiftModal
        recipientName="Ricardo da Silva"
        coins={300}
        message="Um presente especial por fazer parte do Lumeon!"
        rooms={ROOMS}
        characters={CHARACTERS}
        onClaim={async (roomId, charId) => {
          console.log("claimed room:", roomId, "char:", charId);
          await new Promise((r) => setTimeout(r, 1200));
        }}
      />
    </div>
  );
}
