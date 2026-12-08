  <body>
  <div class="orbs" aria-hidden="true"><span></span><span></span><span></span></div>
  <header class="top">
    <div class="wrap">
      <a class="brand glass" href="#">soul <em>agent os</em></a>
      <nav class="nav glass" aria-label="{{nav.label}}">
        <a href="#como">{{nav.how}}</a>
        <a href="#tareas">{{nav.what}}</a>
        <a href="#preguntas">{{nav.faq}}</a>
        <a href="{{@repoUrl}}" data-repo>{{nav.github}}</a>
        <a class="primary" href="#instalar">{{nav.install}}</a>
      </nav>
      {{@switcher}}
    </div>
  </header>

  <main>
    <div class="hero wrap">
      <div class="hero-grid" aria-hidden="true"></div>
      <span class="eyebrow">{{hero.eyebrow}}</span>
      <h1 aria-label="{{hero.titleStart}} {{hero.words.0}}">
        <span class="split" aria-hidden="true">{{hero.titleStart}}</span>
        <span class="rotator" aria-hidden="true" data-words="{{@join:hero.words}}"
          >{{hero.words.0}}</span
        >
      </h1>
      <p class="lead">{{hero.lead}}</p>
      <div class="cta">
        <a class="btn btn-ink" href="#instalar">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4v11" />
            <path d="m7 11 5 5 5-5" />
            <path d="M5 20h14" />
          </svg>
          {{hero.download}}
        </a>
        <a class="btn btn-solid" href="{{@repoUrl}}" data-repo>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m8 7-5 5 5 5" />
            <path d="m16 7 5 5-5 5" />
          </svg>
          {{hero.github}}
        </a>
      </div>
      <p class="fine">
        {{hero.fine}} ·
        <a href="#instalar">{{hero.allWays}}</a>
      </p>

      <div class="demo glass rise" aria-label="{{demo.label}}">
        <p class="msg me step">{{demo.question}}</p>
        <div class="who step"><span class="av" aria-hidden="true">s</span> Soul</div>
        <div class="typing" aria-hidden="true" hidden><i></i><i></i><i></i></div>
        <p class="msg soul step">{{demo.answer}}</p>
        <div class="act step" id="demo-action">
          <p><b>{{demo.verb}}</b> · {{demo.action}}</p>
          <p class="why">{{demo.why}}</p>
          <p class="draft">{{demo.draft}}</p>
          <div class="row">
            <button class="btn btn-ink" type="button" data-approve>{{demo.verb}}</button>
          </div>
          <p class="done" role="status">
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m5 12 5 5L20 7" />
            </svg>
            {{demo.done}}
          </p>
        </div>
      </div>
      <p class="fine">{{demo.note}}</p>
    </div>

    <section class="statement" aria-label="{{statement.label}}">
      <div class="wrap">
        <p data-fill>{{statement.text}}</p>
      </div>
    </section>

    <div class="marquee" aria-hidden="true">
      <div class="marquee-track">{{@chips:marquee.first}}</div>
    </div>
    <div class="marquee reverse" aria-hidden="true">
      <div class="marquee-track">{{@chips:marquee.second}}</div>
    </div>

    <section id="como">
      <div class="wrap">
        <div class="head rise">
          <h2>{{how.title}}</h2>
          <p>{{how.lead}}</p>
        </div>
        <div class="grid">
          <article class="card glass rise spot">
            <span class="ic"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" />
                <path d="m9 12 2 2 4-4" /></svg
            ></span>
            <h3>{{how.cards.0.title}}</h3>
            <p>{{how.cards.0.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="ic"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="13" rx="2" />
                <path d="M8 21h8" />
                <path d="M12 17v4" /></svg
            ></span>
            <h3>{{how.cards.1.title}}</h3>
            <p>{{how.cards.1.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="ic"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <rect x="4" y="10" width="16" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg
            ></span>
            <h3>{{how.cards.2.title}}</h3>
            <p>{{how.cards.2.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="ic"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M4 5h16v11H8l-4 4z" />
                <path d="M8 9h8" />
                <path d="M8 12h5" /></svg
            ></span>
            <h3>{{how.cards.3.title}}</h3>
            <p>{{how.cards.3.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="ic"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" /></svg
            ></span>
            <h3>{{how.cards.4.title}}</h3>
            <p>{{how.cards.4.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="ic"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-3.5-7.1" />
                <path d="M21 4v5h-5" /></svg
            ></span>
            <h3>{{how.cards.5.title}}</h3>
            <p>{{how.cards.5.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="ic"
              ><svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M4 21V8l8-5 8 5v13" />
                <path d="M2 21h20" />
                <path d="M9 21v-6h6v6" /></svg
            ></span>
            <h3>{{how.cards.6.title}}</h3>
            <p>{{how.cards.6.text}}</p>
          </article>
        </div>
      </div>
    </section>

    <section id="tareas">
      <div class="wrap">
        <div class="head rise">
          <h2>{{tasks.title}}</h2>
          <p>{{tasks.lead}}</p>
        </div>
        <div class="grid">
          <article class="card glass rise spot">
            <span class="tag">{{tasks.cards.0.tag}}</span>
            <h3>{{tasks.cards.0.title}}</h3>
            <p>{{tasks.cards.0.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="tag">{{tasks.cards.1.tag}}</span>
            <h3>{{tasks.cards.1.title}}</h3>
            <p>{{tasks.cards.1.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="tag">{{tasks.cards.2.tag}}</span>
            <h3>{{tasks.cards.2.title}}</h3>
            <p>{{tasks.cards.2.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="tag">{{tasks.cards.3.tag}}</span>
            <h3>{{tasks.cards.3.title}}</h3>
            <p>{{tasks.cards.3.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="tag">{{tasks.cards.4.tag}}</span>
            <h3>{{tasks.cards.4.title}}</h3>
            <p>{{tasks.cards.4.text}}</p>
          </article>
          <article class="card glass rise spot">
            <span class="tag">{{tasks.cards.5.tag}}</span>
            <h3>{{tasks.cards.5.title}}</h3>
            <p>{{tasks.cards.5.text}}</p>
          </article>
        </div>
      </div>
    </section>

    <section id="instalar">
      <div class="wrap">
        <div class="head rise">
          <h2>{{install.title}}</h2>
          <p>{{install.lead}}</p>
        </div>
        <div class="install glass rise">
          <div class="seg" role="tablist" aria-label="{{install.tabs}}">
            <button type="button" role="tab" aria-selected="true" aria-controls="mac" id="tab-mac">
              {{install.tabMac}}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="server"
              id="tab-server"
            >
              {{install.tabServer}}
            </button>
          </div>

          <div id="mac" role="tabpanel" aria-labelledby="tab-mac">
            <ol class="steps">
              <li class="glass-2">
                <div>
                  <b>{{install.mac.0.title}}</b>
                  <p>{{install.mac.0.text}}</p>
                  <a class="btn btn-ink" href="{{@downloadUrl}}" data-download>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 4v11" />
                      <path d="m7 11 5 5 5-5" />
                      <path d="M5 20h14" />
                    </svg>
                    {{hero.download}}
                  </a>
                </div>
              </li>
              <li class="glass-2">
                <div>
                  <b>{{install.mac.1.title}}</b>
                  <p>{{install.mac.1.text}}</p>
                </div>
              </li>
              <li class="glass-2">
                <div>
                  <b>{{install.mac.2.title}}</b>
                  <p>{{install.mac.2.text}}</p>
                </div>
              </li>
            </ol>
            <p class="req">{{install.macRequirements}}</p>
          </div>

          <div id="server" role="tabpanel" aria-labelledby="tab-server" hidden>
            <ol class="steps">
              <li class="glass-2">
                <div>
                  <b>{{install.server.0.title}}</b>
                  <p>{{install.server.0.text}}</p>
                  <a class="btn btn-ink" href="{{@requestUrl}}"> {{install.requestAccess}} </a>
                </div>
              </li>
              <li class="glass-2">
                <div>
                  <b>{{install.server.1.title}}</b>
                  <p>{{install.server.1.text}}</p>
                </div>
              </li>
              <li class="glass-2">
                <div>
                  <b>{{install.server.2.title}}</b>
                  <p>{{install.server.2.text}}</p>
                </div>
              </li>
            </ol>
            <p class="req">{{install.serverNote}}</p>
          </div>
        </div>
      </div>
    </section>

    <section id="preguntas">
      <div class="wrap">
        <div class="head rise">
          <h2>{{faq.title}}</h2>
        </div>
        <div class="faq">
          <details class="glass rise spot">
            <summary>{{faq.items.0.q}}</summary>
            <p>{{faq.items.0.a}}</p>
          </details>
          <details class="glass rise spot">
            <summary>{{faq.items.1.q}}</summary>
            <p>{{faq.items.1.a}}</p>
          </details>
          <details class="glass rise spot">
            <summary>{{faq.items.2.q}}</summary>
            <p>{{faq.items.2.a}}</p>
          </details>
          <details class="glass rise spot">
            <summary>{{faq.items.3.q}}</summary>
            <p>{{faq.items.3.a}}</p>
          </details>
          <details class="glass rise spot">
            <summary>{{faq.items.4.q}}</summary>
            <p>{{faq.items.4.a}}</p>
          </details>
          <details class="glass rise spot">
            <summary>{{faq.items.5.q}}</summary>
            <p>{{faq.items.5.a}}</p>
          </details>
          <details class="glass rise spot">
            <summary>{{faq.items.6.q}}</summary>
            <p>{{faq.items.6.a}}</p>
          </details>
        </div>
      </div>
    </section>

    <section>
      <div class="wrap">
        <div class="closing glass rise">
          <h2>{{closing.title}}</h2>
          <p>{{closing.text}}</p>
          <div class="cta">
            <a class="btn btn-ink" href="#instalar">{{closing.cta}}</a>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer>
    <div class="wrap">
      <span class="mark">soul</span>
      <span>{{footer.license}} · <a href="{{@repoUrl}}" data-repo>GitHub</a></span>
    </div>
  </footer>

