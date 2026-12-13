import { Link } from 'react-router-dom'
import { Loading } from '../components/ProtectedRoute'
import { GroupCard } from '../components/studyGroups'
import { Notice, btnCls } from '../components/ui'
import { useStudyGroups } from '../lib/useStudyGroups'

export default function MyStudyGroups() {
  const { groups, error, reload } = useStudyGroups()

  if (error) {
    return (
      <div>
        <Notice kind="error">{error}</Notice>
        <button className={btnCls} onClick={reload}>Try again</button>
      </div>
    )
  }

  if (!groups) return <Loading label="Loading your study groups…" />

  const organized = groups.filter((g) => g.is_organizer)
  const participating = groups.filter((g) => g.is_member && !g.is_organizer)

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">My Study Groups</h1>
          <p className="mt-1 text-sm text-slate-600">
            Study groups you organize or have joined as a participant.
          </p>
        </div>
        <Link to="/study-groups/create" className={btnCls}>
          + Create Study Group
        </Link>
      </div>

      {/* Groups organized by student */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-navy-900">Groups You Organize ({organized.length})</h2>
        {organized.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
            You haven't created any study groups yet.{' '}
            <Link to="/study-groups/create" className="font-semibold text-brand-600 underline">
              Create your first group
            </Link>
          </p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {organized.map((g) => (
              <GroupCard key={g.id} group={g} onChanged={reload} />
            ))}
          </ul>
        )}
      </section>

      {/* Groups joined by student */}
      <section className="mt-10">
        <h2 className="text-lg font-bold text-navy-900">Joined as Participant ({participating.length})</h2>
        {participating.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
            You haven't joined any peer study groups yet.{' '}
            <Link to="/study-groups" className="font-semibold text-brand-600 underline">
              Discover active groups
            </Link>
          </p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {participating.map((g) => (
              <GroupCard key={g.id} group={g} onChanged={reload} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

