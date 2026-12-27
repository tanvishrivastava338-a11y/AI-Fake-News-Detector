import React, { useState } from 'react';
import axios from 'axios';

interface ClassScore {
  id: number;
  label: string;
  score: number;
}

interface TextResult {
  prediction: string;
  predicted_class_id: number;
  model_score: number;
  score_margin: number;
  normalized_entropy: number;
  class_scores: ClassScore[];
  model: string;
  dataset: string;
  evaluation: {
    test_accuracy: number;
    test_macro_f1: number;
    test_samples: number;
  };
  limitations: string[];
}

interface MediaResult {
  label: string;
  analysis_type: string;
  authenticity_prediction: string | null;
  note?: string;
  [key: string]: unknown;
}

const formatLabel = (label: string) =>
  label.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function Home() {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const [textResult, setTextResult] = useState<TextResult | null>(null);
  const [mediaResult, setMediaResult] = useState<MediaResult | null>(null);

  const [loadingText, setLoadingText] = useState(false);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const [textError, setTextError] = useState('');
  const [mediaError, setMediaError] = useState('');

  async function analyzeText() {
    if (!text.trim()) {
      setTextError('Enter a claim or news statement first.');
      return;
    }

    setTextError('');
    setTextResult(null);
    setLoadingText(true);

    try {
      const response = await axios.post<TextResult>(
        '/api/analyze/text',
        { text: text.trim() }
      );

      setTextResult(response.data);

    } catch (error: unknown) {
      const responseError = error as {
  response?: {
    data?: {
      error?: string;
    };
  };
  message?: string;
};

const message =
  responseError.response?.data?.error ||
  responseError.message ||
  'Unable to analyze the text.';
      setTextError(message);

    } finally {
      setLoadingText(false);
    }
  }

  async function analyzeMedia() {
    if (!file) {
      setMediaError('Select an image first.');
      return;
    }

    setMediaError('');
    setMediaResult(null);
    setLoadingMedia(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await axios.post<MediaResult>(
        '/api/analyze/media',
        formData
      );

      setMediaResult(response.data);

    } catch (error: unknown) {
      const responseError = error as {
  response?: {
    data?: {
      error?: string;
    };
  };
  message?: string;
};

const message =
  responseError.response?.data?.error ||
  responseError.message ||
  'Unable to analyze the image.';
      setMediaError(message);

    } finally {
      setLoadingMedia(false);
    }
  }

  return (
    <>
      <main className="page">
        <nav className="navbar">
          <div className="brand">
            <div className="brand-icon">M</div>
            <span>VERITY<span className="brand-light"> AI</span></span>
          </div>

          <div className="nav-status">
            <span className="status-dot"></span>
            Research Preview
          </div>
        </nav>

        <section className="hero">
          <div className="eyebrow">
            INTELLIGENCE • AUTHENTICITY • ANALYSIS
          </div>

          <h1>
            Look beyond the <span>headline.</span>
          </h1>

          <p>
            An experimental AI platform for exploring claim
            classification and digital media characteristics.
          </p>

          <div className="hero-tags">
            <span>01 / TEXT ANALYSIS</span>
            <span>02 / MEDIA ANALYSIS</span>
          </div>
        </section>

        <section className="workspace">
          {/* TEXT ANALYSIS */}

          <div className="panel">
            <div className="panel-heading">
              <div className="panel-number">01</div>

              <div>
                <div className="panel-label">NATURAL LANGUAGE PROCESSING</div>
                <h2>Claim Analysis</h2>
                <p>Explore the classification of a written claim.</p>
              </div>
            </div>

            <textarea
              value={text}
              onChange={e => {
                setText(e.target.value);
                setTextError('');
                setTextResult(null);
              }}
              placeholder="Paste a statement or news claim here..."
              maxLength={10000}
            />

            <div className="input-footer">
              <span>Maximum 10,000 characters</span>
              <span>{text.length.toLocaleString()} / 10,000</span>
            </div>

            {textError && (
              <div className="error-message">{textError}</div>
            )}

            <button
              className="primary-button"
              onClick={analyzeText}
              disabled={loadingText}
            >
              {loadingText ? 'PROCESSING CLAIM...' : 'ANALYZE CLAIM'}
              <span>↗</span>
            </button>

            {textResult && (
              <div className="result-section">
                <div className="result-heading">
                  <span className="section-caption">CLASSIFICATION OUTPUT</span>
                  <span className="experimental-badge">EXPERIMENTAL MODEL</span>
                </div>

                <div className="prediction-box">
                  <span className="prediction-label">
                    PREDICTED CATEGORY
                  </span>

                  <h3>{formatLabel(textResult.prediction)}</h3>

                  <p>
                    This is the model's most likely training-dataset
                    category, not an independently verified verdict.
                  </p>
                </div>

                <div className="metric-grid">
                  <div className="metric">
                    <span>MODEL SCORE</span>
                    <strong>
                      {(textResult.model_score * 100).toFixed(1)}%
                    </strong>
                  </div>

                  <div className="metric">
                    <span>SCORE MARGIN</span>
                    <strong>
                      {(textResult.score_margin * 100).toFixed(1)}%
                    </strong>
                  </div>

                  <div className="metric">
                    <span>NORMALIZED ENTROPY</span>
                    <strong>
                      {textResult.normalized_entropy.toFixed(3)}
                    </strong>
                  </div>
                </div>

                <div className="distribution">
                  <h4>CLASS SCORE DISTRIBUTION</h4>

                  {textResult.class_scores.map(item => (
                    <div className="score-row" key={item.id}>
                      <div className="score-info">
                        <span>{formatLabel(item.label)}</span>
                        <span>{(item.score * 100).toFixed(2)}%</span>
                      </div>

                      <div className="score-track">
                        <div
                          className="score-fill"
                          style={{
                            width: `${Math.min(item.score * 100, 100)}%`
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="evaluation">
                  <h4>MODEL EVALUATION</h4>

                  <div className="evaluation-grid">
                    <div>
                      <span>Test accuracy</span>
                      <strong>
                        {(textResult.evaluation.test_accuracy * 100).toFixed(2)}%
                      </strong>
                    </div>

                    <div>
                      <span>Test macro F1</span>
                      <strong>
                        {(textResult.evaluation.test_macro_f1 * 100).toFixed(2)}%
                      </strong>
                    </div>

                    <div>
                      <span>Test samples</span>
                      <strong>
                        {textResult.evaluation.test_samples.toLocaleString()}
                      </strong>
                    </div>
                  </div>

                  <p>
                    Dataset: {textResult.dataset}
                  </p>
                </div>

                <div className="limitations">
                  <h4>IMPORTANT LIMITATIONS</h4>

                  {textResult.limitations.map((item, index) => (
                    <p key={index}>• {item}</p>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* MEDIA ANALYSIS */}

          <div className="panel">
            <div className="panel-heading">
              <div className="panel-number">02</div>

              <div>
                <div className="panel-label">COMPUTER VISION</div>
                <h2>Media Analysis</h2>
                <p>Examine basic technical image characteristics.</p>
              </div>
            </div>

            <label className="upload-area">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={e => {
                  const selected = e.target.files?.[0] ?? null;

                  if (selected && selected.size > 10 * 1024 * 1024) {
                    setMediaError('Image must be smaller than 10 MB.');
                    setFile(null);
                    return;
                  }

                  setFile(selected);
                  setMediaError('');
                  setMediaResult(null);
                }}
              />

              <div className="upload-symbol">↑</div>

              <strong>
                {file ? file.name : 'Choose an image'}
              </strong>

              <span>
                PNG, JPG, JPEG, WEBP or GIF · Maximum 10 MB
              </span>

              {file && (
                <span className="file-size">
                  {(file.size / (1024 * 1024)).toFixed(2)} MB
                </span>
              )}
            </label>

            {mediaError && (
              <div className="error-message">{mediaError}</div>
            )}

            <button
              className="primary-button"
              onClick={analyzeMedia}
              disabled={loadingMedia}
            >
              {loadingMedia ? 'PROCESSING IMAGE...' : 'ANALYZE IMAGE'}
              <span>↗</span>
            </button>

            {mediaResult && (
              <div className="result-section">
                <div className="result-heading">
                  <span className="section-caption">IMAGE ANALYSIS OUTPUT</span>
                  <span className="experimental-badge">QUALITY SCREENING</span>
                </div>

                <div className="prediction-box">
                  <span className="prediction-label">ANALYSIS STATUS</span>

                  <h3>{formatLabel(mediaResult.label || 'Not assessed')}</h3>

                  <p>
                    {mediaResult.note ||
                      'Technical image characteristics were analyzed.'}
                  </p>
                </div>

                <div className="evaluation">
                  <h4>ANALYSIS DETAILS</h4>

                  <div className="detail-row">
                    <span>Analysis type</span>
                    <strong>
                      {mediaResult.analysis_type || 'Image quality'}
                    </strong>
                  </div>

                  <div className="detail-row">
                    <span>Authenticity prediction</span>
                    <strong>
                      {mediaResult.authenticity_prediction || 'Not available'}
                    </strong>
                  </div>

                  {Object.entries(mediaResult)
                    .filter(([key]) =>
                      ![
                        'label',
                        'analysis_type',
                        'authenticity_prediction',
                        'note'
                      ].includes(key)
                    )
                    .map(([key, value]) => (
                      <div className="detail-row" key={key}>
                        <span>{formatLabel(key)}</span>
                        <strong>
                          {typeof value === 'object'
                            ? JSON.stringify(value)
                            : String(value)}
                        </strong>
                      </div>
                    ))}
                </div>

                <div className="limitations">
                  <h4>IMPORTANT LIMITATION</h4>
                  <p>
                    Image-quality measurements cannot establish whether
                    an image is AI-generated, manipulated, or authentic.
                    A dedicated trained authenticity detector is not
                    currently connected.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="disclaimer">
          <div className="disclaimer-icon">i</div>

          <div>
            <strong>Research tool, not a fact-checking authority.</strong>
            <p>
              Model predictions are experimental outputs. They do not
              establish the truth of a claim or the authenticity of an image.
              Independent verification and reliable supporting evidence
              are necessary.
            </p>
          </div>
        </section>

        <footer>
          <div>VERITY AI</div>
          <span>EXPERIMENTAL MISINFORMATION & MEDIA ANALYSIS PLATFORM</span>
          <span>BUILT FOR RESEARCH AND EDUCATION</span>
        </footer>
      </main>

      <style jsx global>{`
        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          background: #0b1018;
          color: #e8edf5;
          font-family: Inter, Arial, sans-serif;
        }

        button, textarea {
          font: inherit;
        }

        .page {
          max-width: 1200px;
          margin: auto;
          padding: 0 35px;
        }

        .navbar {
          height: 85px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #222b37;
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 17px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .brand-icon {
          width: 37px;
          height: 37px;
          display: grid;
          place-items: center;
          background: #d7f36b;
          color: #101610;
          border-radius: 10px;
          font-size: 20px;
        }

        .brand-light {
          color: #d7f36b;
        }

        .nav-status {
          color: #a4b0c0;
          font-size: 12px;
          border: 1px solid #303b49;
          padding: 9px 14px;
          border-radius: 30px;
        }

        .status-dot {
          display: inline-block;
          width: 7px;
          height: 7px;
          background: #d7f36b;
          border-radius: 50%;
          margin-right: 8px;
        }

        .hero {
          padding: 85px 0 65px;
          max-width: 750px;
        }

        .eyebrow, .panel-label, .section-caption {
          color: #d7f36b;
          font-size: 10px;
          letter-spacing: 2px;
          font-weight: 800;
        }

        .hero h1 {
          font-size: clamp(40px, 6vw, 68px);
          line-height: 1.08;
          margin: 22px 0;
          letter-spacing: -2.5px;
        }

        .hero h1 span {
          color: #d7f36b;
        }

        .hero > p {
          max-width: 600px;
          color: #9ba8b9;
          font-size: 16px;
          line-height: 1.8;
        }

        .hero-tags {
          display: flex;
          gap: 25px;
          margin-top: 30px;
          color: #728093;
          font-size: 10px;
          letter-spacing: 1px;
        }

        .workspace {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 22px;
          align-items: start;
        }

        .panel {
          background: #121b27;
          border: 1px solid #283444;
          border-radius: 17px;
          padding: 27px;
          min-width: 0;
        }

        .panel-heading {
          display: flex;
          gap: 15px;
          margin-bottom: 27px;
        }

        .panel-number {
          color: #d7f36b;
          font-size: 17px;
          font-weight: 800;
          padding-top: 2px;
        }

        .panel h2 {
          margin: 8px 0;
          font-size: 23px;
        }

        .panel-heading p {
          margin: 0;
          color: #8795a8;
          font-size: 13px;
          line-height: 1.6;
        }

        textarea {
          width: 100%;
          min-height: 165px;
          resize: vertical;
          background: #0b121c;
          border: 1px solid #344255;
          border-radius: 10px;
          padding: 15px;
          color: #edf2f8;
          outline: none;
          font-size: 13px;
          line-height: 1.7;
        }

        textarea:focus {
          border-color: #d7f36b;
        }

        textarea::placeholder {
          color: #687789;
        }

        .input-footer {
          display: flex;
          justify-content: space-between;
          color: #718094;
          font-size: 10px;
          margin: 10px 0 20px;
        }

        .primary-button {
          width: 100%;
          border: none;
          background: #d7f36b;
          color: #111a12;
          padding: 15px;
          border-radius: 8px;
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 1px;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .primary-button:disabled {
          opacity: 0.55;
          cursor: wait;
        }

        .primary-button span {
          font-size: 17px;
        }

        .upload-area {
          min-height: 220px;
          border: 1px dashed #48576a;
          border-radius: 12px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 13px;
          cursor: pointer;
          background: #0b121c;
          text-align: center;
          padding: 20px;
        }

        .upload-area:hover {
          border-color: #d7f36b;
        }

        .upload-area input {
          display: none;
        }

        .upload-symbol {
          font-size: 35px;
          color: #d7f36b;
        }

        .upload-area strong {
          font-size: 14px;
          overflow-wrap: anywhere;
        }

        .upload-area span {
          font-size: 11px;
          color: #8290a3;
        }

        .upload-area .file-size {
          color: #d7f36b;
        }

        .error-message {
          color: #ff9999;
          font-size: 12px;
          padding: 12px;
          background: #391e27;
          border-radius: 8px;
          margin: 14px 0;
        }

        .result-section {
          border-top: 1px solid #2c3949;
          margin-top: 25px;
          padding-top: 23px;
        }

        .result-heading {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          align-items: center;
          margin-bottom: 15px;
        }

        .experimental-badge {
          color: #e6c37b;
          font-size: 9px;
          letter-spacing: 1px;
          border: 1px solid #665535;
          border-radius: 20px;
          padding: 6px 9px;
        }

        .prediction-box {
          background: #1b2834;
          border-radius: 10px;
          padding: 19px;
        }

        .prediction-label {
          font-size: 9px;
          color: #9aa8b8;
          letter-spacing: 1.5px;
        }

        .prediction-box h3 {
          font-size: 25px;
          margin: 10px 0;
          color: #d7f36b;
        }

        .prediction-box p {
          color: #9ba8b9;
          font-size: 11px;
          line-height: 1.7;
          margin: 0;
        }

        .metric-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
          margin-top: 12px;
        }

        .metric {
          background: #0c1520;
          border: 1px solid #263444;
          padding: 12px 9px;
          border-radius: 8px;
        }

        .metric span, .evaluation-grid span {
          display: block;
          color: #8190a3;
          font-size: 9px;
          line-height: 1.5;
        }

        .metric strong {
          display: block;
          margin-top: 8px;
          font-size: 17px;
        }

        .distribution, .evaluation, .limitations {
          margin-top: 23px;
        }

        .distribution h4, .evaluation h4, .limitations h4 {
          font-size: 10px;
          letter-spacing: 1.5px;
          color: #d7f36b;
          margin-bottom: 17px;
        }

        .score-row {
          margin-bottom: 15px;
        }

        .score-info {
          display: flex;
          justify-content: space-between;
          color: #b6c1cf;
          font-size: 11px;
          margin-bottom: 7px;
        }

        .score-track {
          height: 5px;
          background: #293747;
          border-radius: 10px;
          overflow: hidden;
        }

        .score-fill {
          height: 100%;
          background: #d7f36b;
          border-radius: 10px;
        }

        .evaluation {
          background: #0c1520;
          border: 1px solid #283647;
          border-radius: 10px;
          padding: 17px;
        }

        .evaluation-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
        }

        .evaluation-grid strong {
          display: block;
          font-size: 17px;
          margin-top: 8px;
        }

        .evaluation > p {
          font-size: 10px;
          color: #8190a3;
          margin: 17px 0 0;
          overflow-wrap: anywhere;
        }

        .detail-row {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          border-bottom: 1px solid #293747;
          padding: 11px 0;
          font-size: 11px;
        }

        .detail-row span {
          color: #8d9bae;
        }

        .detail-row strong {
          color: #dce4ee;
          text-align: right;
          overflow-wrap: anywhere;
          max-width: 60%;
        }

        .limitations {
          background: #302b20;
          border: 1px solid #51452c;
          border-radius: 10px;
          padding: 16px;
        }

        .limitations h4 {
          color: #e6c37b;
        }

        .limitations p {
          color: #d1c5a8;
          font-size: 11px;
          line-height: 1.7;
          margin: 8px 0;
        }

        .disclaimer {
          display: flex;
          gap: 16px;
          margin: 30px 0 70px;
          background: #151f2b;
          border: 1px solid #344255;
          border-radius: 12px;
          padding: 22px;
        }

        .disclaimer-icon {
          width: 26px;
          height: 26px;
          border: 1px solid #d7f36b;
          color: #d7f36b;
          border-radius: 50%;
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }

        .disclaimer strong {
          font-size: 13px;
        }

        .disclaimer p {
          color: #98a6b7;
          font-size: 11px;
          line-height: 1.8;
          margin-bottom: 0;
        }

        footer {
          border-top: 1px solid #273343;
          padding: 25px 0;
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 15px;
          color: #728094;
          font-size: 9px;
          letter-spacing: 1px;
        }

        footer div {
          color: #d7f36b;
          font-weight: 900;
          font-size: 13px;
        }

        @media (max-width: 800px) {
          .workspace {
            grid-template-columns: 1fr;
          }

          .hero {
            padding: 60px 0 45px;
          }
        }

        @media (max-width: 500px) {
          .page {
            padding: 0 17px;
          }

          .panel {
            padding: 19px;
          }

          .hero h1 {
            letter-spacing: -1.5px;
          }

          .hero-tags {
            flex-direction: column;
            gap: 10px;
          }

          .metric-grid {
            grid-template-columns: 1fr;
          }

          footer {
            flex-direction: column;
          }
        }
      `}</style>
    </>
  );
}