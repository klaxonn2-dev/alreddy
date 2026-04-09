import { useParams } from 'react-router-dom';

export default function ViewerPage({ user }) {
  const { slug } = useParams();
  return (
    <div style={{ padding: 40 }}>
      <p style={{ color: '#555' }}>Viewer for: {slug} — coming in Task 7</p>
    </div>
  );
}
