import React, { Component } from 'react';
import axios from 'axios';
import {
  MAX_INDEX,
  validateClientIndex,
  normalizeSeenIndices,
  normalizeCurrentValues,
  hasPendingValues,
  extractApiErrorMessage
} from './fibModel';

class Fib extends Component {
  constructor(props) {
    super(props);
    this.state = {
      seenIndices: [],
      entries: [],
      indexInput: '',
      touched: false,
      fieldError: '',
      apiError: '',
      statusMessage: '',
      loading: true,
      submitting: false
    };
    this.inputRef = React.createRef();
    this.mounted = false;
    this.pollTimer = null;
    this.pollRemaining = 0;
  }

  componentDidMount() {
    this.mounted = true;
    this.refreshAll();
  }

  componentWillUnmount() {
    this.mounted = false;
    this.clearPollTimer();
  }

  clearPollTimer() {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  schedulePollIfNeeded(entries) {
    this.clearPollTimer();
    if (!this.mounted || !hasPendingValues(entries) || this.pollRemaining <= 0) {
      return;
    }
    this.pollRemaining -= 1;
    this.pollTimer = setTimeout(() => {
      this.refreshAll(true);
    }, 750);
  }

  refreshAll = async (silent = false) => {
    if (!silent && this.mounted) {
      this.setState({ loading: true, apiError: '' });
    }

    try {
      const [valuesResponse, indicesResponse] = await Promise.all([
        axios.get('/api/values/current'),
        axios.get('/api/values/all')
      ]);

      if (!this.mounted) {
        return;
      }

      const entries = normalizeCurrentValues(valuesResponse.data);
      const seenIndices = normalizeSeenIndices(indicesResponse.data);

      this.setState({
        entries,
        seenIndices,
        loading: false,
        apiError: ''
      });

      this.schedulePollIfNeeded(entries);
    } catch (err) {
      if (!this.mounted) {
        return;
      }
      this.setState({
        loading: false,
        apiError: extractApiErrorMessage(err)
      });
    }
  };

  handleInputChange = event => {
    const nextValue = event.target.value;
    this.setState(prevState => ({
      indexInput: nextValue,
      fieldError: prevState.fieldError ? '' : prevState.fieldError,
      statusMessage: ''
    }));
  };

  handleInputBlur = () => {
    const { indexInput, touched } = this.state;
    if (!touched && !indexInput.trim()) {
      return;
    }
    const result = validateClientIndex(indexInput, MAX_INDEX);
    this.setState({
      touched: true,
      fieldError: result.ok ? '' : result.error
    });
  };

  handleSubmit = async event => {
    event.preventDefault();
    if (this.state.submitting) {
      return;
    }

    const validation = validateClientIndex(this.state.indexInput, MAX_INDEX);
    if (!validation.ok) {
      this.setState({
        touched: true,
        fieldError: validation.error,
        statusMessage: ''
      });
      if (this.inputRef.current && typeof this.inputRef.current.focus === 'function') {
        this.inputRef.current.focus();
      }
      return;
    }

    this.setState({
      submitting: true,
      fieldError: '',
      apiError: '',
      statusMessage: ''
    });

    try {
      await axios.post('/api/values', {
        index: validation.value
      });

      if (!this.mounted) {
        return;
      }

      this.pollRemaining = 6;
      this.setState({
        indexInput: '',
        touched: false,
        submitting: false,
        statusMessage: `Queued Fibonacci calculation for index ${validation.value}.`
      });

      await this.refreshAll(true);
    } catch (err) {
      if (!this.mounted) {
        return;
      }
      this.setState({
        submitting: false,
        apiError: extractApiErrorMessage(err)
      });
    }
  };

  render() {
    const {
      seenIndices,
      entries,
      indexInput,
      fieldError,
      apiError,
      statusMessage,
      loading,
      submitting
    } = this.state;

    const describedBy = fieldError ? 'fib-index-hint fib-index-error' : 'fib-index-hint';

    return (
      <div className="fib-layout">
        <section className="card" aria-labelledby="submit-heading">
          <div className="card-header">
            <h2 id="submit-heading">Compute Fibonacci Value</h2>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                this.pollRemaining = 2;
                this.refreshAll(false);
              }}
            >
              Refresh
            </button>
          </div>

          <form onSubmit={this.handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="fib-index-input">Fibonacci index</label>
              <span id="fib-index-hint" className="field-hint">
                Whole number from 0 to {MAX_INDEX}. Submitted indices are persisted in PostgreSQL and evaluated asynchronously through Redis pub/sub.
              </span>
              <div className="input-row">
                <input
                  ref={this.inputRef}
                  id="fib-index-input"
                  name="index"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck="false"
                  required
                  value={indexInput}
                  onChange={this.handleInputChange}
                  onBlur={this.handleInputBlur}
                  aria-invalid={fieldError ? 'true' : undefined}
                  aria-describedby={describedBy}
                />
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Calculate'}
                </button>
              </div>
              {fieldError ? (
                <p id="fib-index-error" className="error-inline" role="alert">
                  {fieldError}
                </p>
              ) : null}
            </div>
          </form>

          {apiError ? (
            <div className="banner banner-error" role="alert">
              {apiError}
            </div>
          ) : null}

          <div className="visually-hidden" role="status" aria-live="polite">
            {statusMessage}
          </div>
          {statusMessage ? <p className="status-note">{statusMessage}</p> : null}
        </section>

        <section className="card" aria-labelledby="ledger-heading">
          <h2 id="ledger-heading">Submitted Index Ledger (PostgreSQL)</h2>
          {loading && seenIndices.length === 0 ? (
            <progress aria-label="Loading submitted indices" />
          ) : seenIndices.length === 0 ? (
            <p className="empty-state">No indices submitted yet.</p>
          ) : (
            <ul className="chip-list" role="list">
              {seenIndices.map((num, idx) => (
                <li key={`${num}-${idx}`} className="chip">
                  {num}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="results-heading">
          <h2 id="results-heading">Calculated Values (Redis Cache)</h2>
          {loading && entries.length === 0 ? (
            <progress aria-label="Loading calculated Fibonacci values" />
          ) : entries.length === 0 ? (
            <p className="empty-state">Submit an index above to compute its Fibonacci value.</p>
          ) : (
            <div className="table-wrap">
              <table className="results-table">
                <caption className="visually-hidden">
                  Calculated Fibonacci values by submitted index
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Index</th>
                    <th scope="col">Fibonacci Value</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map(entry => (
                    <tr key={entry.index}>
                      <td className="num-cell">{entry.index}</td>
                      <td className="num-cell">{entry.pending ? '—' : entry.value}</td>
                      <td>
                        <span className={entry.pending ? 'badge badge-pending' : 'badge badge-ready'}>
                          {entry.pending ? 'Pending worker' : 'Computed'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }
}

export default Fib;
