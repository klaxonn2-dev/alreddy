import { useParams } from 'react-router-dom';
import { LiveMap } from '@liveblocks/client';
import { RoomProvider } from '../liveblocks.config';
import { useAuth } from '../context/AuthContext';
import Viewer from './Viewer';

export default function ViewerPage() {
  const { slug } = useParams();
  const { user, loading }  = useAuth();

  // Wait for auth to resolve before mounting the Viewer — prevents null/undefined user crash
  if (loading) return null;

  // Viewer is public — user may be null for unauthenticated viewers
  const name   = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Anonymous';
  const avatar = user?.user_metadata?.avatar_url || '';
  const userId = user?.id || '';

  return (
    <RoomProvider
      id={`deck-${slug}-v2`}
      initialPresence={{
        cursor: null,
        name,
        avatar,
        role: '',
        userId,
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
