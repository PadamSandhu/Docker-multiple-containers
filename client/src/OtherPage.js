import React from 'react';
import { Link } from 'react-router-dom';

function OtherPage() {
  return (
    <section className="card" aria-labelledby="topology-heading">
      <h2 id="topology-heading">Container Routing Topology</h2>
      <p className="topology-copy">
        Requests enter through the Nginx gateway on port 80. Static and client-routed paths forward to the React container on port 3000, while <code>/api/*</code> paths strip the prefix and forward to the Express API on port 5000.
      </p>
      <dl className="topology-grid">
        <div>
          <dt>Gateway</dt>
          <dd>Nginx reverse proxy routing HTTP and WebSocket upgrade traffic.</dd>
        </div>
        <div>
          <dt>Ledger</dt>
          <dd>PostgreSQL table recording every accepted index submission.</dd>
        </div>
        <div>
          <dt>Cache &amp; Bus</dt>
          <dd>Redis hash storing results alongside an <code>insert</code> pub/sub channel.</dd>
        </div>
        <div>
          <dt>Worker</dt>
          <dd>Node subscriber computing iterative O(n) Fibonacci values asynchronously.</dd>
        </div>
      </dl>
      <p>
        <Link to="/" className="back-link">
          Return to calculator
        </Link>
      </p>
    </section>
  );
}

export default OtherPage;
