import { createClient, LiveMap } from '@liveblocks/client';
import { createRoomContext } from '@liveblocks/react';

type Presence = {
  cursor: { x: number; y: number } | null;
  name: string;
  avatar: string;
  role: string;
  userId: string | null;
  currentStroke: { points: { x: number; y: number }[]; color: string } | null;
};

type Storage = {
  currentSlide: number;
  presenterId: string | null;
  presenterConnectionId: number | null;
  joined: LiveMap<string, number>;
  slideOrder: string | null;
};

type UserMeta = {
  id: string;
  info: { name: string; avatar: string; role: string };
};

type RoomEvent =
  | { type: 'CONFETTI'; seed: number }
  | { type: 'STROKE_DONE'; points: { x: number; y: number }[]; color: string };

const client = createClient({
  publicApiKey: import.meta.env.VITE_LIVEBLOCKS_PUBLIC_KEY,
});

export const {
  RoomProvider,
  useMyPresence,
  useUpdateMyPresence,
  useStorage,
  useMutation,
  useOthers,
  useSelf,
  useBroadcastEvent,
  useEventListener,
} = createRoomContext<Presence, Storage, UserMeta, RoomEvent>(client);
