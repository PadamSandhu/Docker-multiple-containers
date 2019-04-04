import React, { Component } from 'react';
import { BrowserRouter as Router, Route, Link } from 'react-router-dom';
import './App.css';
import OtherPage from './OtherPage';
import Fib from './Fib';

class App extends Component {
  render() {
    return (
      <Router>
        <div className="app-shell">
          <header className="site-header">
            <div className="header-inner">
              <h1 className="site-title">Fibonacci Distributed Calculator</h1>
              <nav aria-label="Primary" className="site-nav">
                <Link to="/" className="nav-link">
                  Calculator
                </Link>
                <Link to="/otherpage" className="nav-link">
                  Topology
                </Link>
              </nav>
            </div>
          </header>
          <main id="main-content" className="site-main">
            <Route exact path="/" component={Fib} />
            <Route path="/otherpage" component={OtherPage} />
          </main>
        </div>
      </Router>
    );
  }
}

export default App;
