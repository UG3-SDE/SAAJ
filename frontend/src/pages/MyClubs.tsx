import { Link } from "react-router-dom";
import { Loading } from "../components/ProtectedRoute";
import { ClubCard } from "../components/clubs";
import { Notice, btnCls } from "../components/ui";
import { useClubs } from "../lib/useClubs";

export default function MyClubs() {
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
  if (!clubs) return <Loading label="Loading your clubs…" />;
  const mine = clubs.filter((c) => c.is_member);

  return (
    <div>
      <h1 className="text-2xl font-bold">My clubs</h1>
      {mine.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center">
          You haven't joined any clubs yet.{" "}
          <Link to="/clubs" className="underline">
            Browse clubs
          </Link>
        </p>
      ) : (
        <ul
          className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Clubs you belong to"
        >
          {mine.map((c) => (
            <ClubCard key={c.id} club={c} onChanged={reload} />
          ))}
        </ul>
      )}
    </div>
  );
}
