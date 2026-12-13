import { Link } from 'react-router-dom'

export default function AccessDenied() {
  return (
    <div>
      <h1 className="text-2xl font-bold">Access denied</h1>
      <p className="mt-2">You don't have permission to view this page.</p>
      <Link to="/clubs" className="mt-3 inline-block underline">Back to clubs</Link>
    </div>
  )
}

