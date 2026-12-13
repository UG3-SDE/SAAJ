import { Link } from "react-router-dom";
import { Loading } from "../components/ProtectedRoute";
import { Notice, btnCls } from "../components/ui";
import { useClubs } from "../lib/useClubs";
import AccessDenied from "./AccessDenied";

export default function LeaderDashboard() {
  const { clubs, error, reload } = useClubs();
  if (error) {
    return (
      <div>
        <Notice kind="error">{error}</Notice>
        <button className={btnCls} onClick={reload}>
          Try again
        </button>
      </div>
    );
  }
  if (!clubs) return <Loading />;
  const led = clubs.filter((c) => c.is_leader);
  // UI convenience only; every action on the club page is checked again by the database.
  if (led.length === 0) return <AccessDenied />;

  return (
    <div>
      <h1 className="text-2xl font-bold">Club leader dashboard</h1>
      <p className="mt-1 text-sm text-slate-600">
        Open a club to edit its description and publish or manage club
        announcements.
      </p>
      <ul
        className="mt-6 grid gap-4 sm:grid-cols-2"
        aria-label="Clubs you lead"
      >
        {led.map((c) => (
          <li
            key={c.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-navy-900">{c.name}</h2>
            <p className="mt-1 text-sm text-slate-600">
              {c.member_count} {c.member_count === 1 ? "member" : "members"}
            </p>
            <Link
              to={`/clubs/${c.id}`}
              className={`${btnCls} mt-3 inline-block`}
            >
              Manage club
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
