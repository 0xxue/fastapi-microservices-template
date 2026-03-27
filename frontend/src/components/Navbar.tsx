import { Link } from 'react-router-dom';

export default function Navbar() {
  return (
    <div className="navbar bg-base-100 shadow-lg">
      <div className="flex-1">
        <Link to="/" className="btn btn-ghost text-xl">
          PredictMarket
        </Link>
      </div>
      <div className="flex-none">
        <ul className="menu menu-horizontal px-1">
          <li>
            <Link to="/">Markets</Link>
          </li>
          <li>
            <Link to="/platform_d">Platform D</Link>
          </li>
          <li>
            <Link to="/leaderboard">Leaderboard</Link>
          </li>
          <li>
            <a href="/api/docs" target="_blank" rel="noopener noreferrer">
              API Docs
            </a>
          </li>
        </ul>
      </div>
    </div>
  );
}
