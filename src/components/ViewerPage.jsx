import { useParams } from 'react-router-dom';
import { LiveMap } from '@liveblocks/client';
import { RoomProvider } from '../liveblocks.config';
import Viewer from './Viewer';

export default function ViewerPage({ user }) {
  const { slug } = useParams();

  return (
    <RoomProvider
      id={`deck-${slug}-v2`}
      initialPresence={{
        cursor: null,
        name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Anonymous',
        avatar: user.user_metadata?.avatar_url || '',
        role: '',
        userId: user.id,
        currentStroke: null,
      }}
      initialStorage={{
        currentSlide: 0,
        presenterId: null,
        presenterConnectionId: null,
        joined: new LiveMap([]),
        slideOrder: null,
      }}
    >
      <Viewer slug={slug} user={user} />
    </RoomProvider>
  );
}
