// Cambios sobre el código base para que la app use t() en los textos traducidos.
// Cada par es [buscar, reemplazo] o [buscar, reemplazo, marca]. Un par se salta si el archivo ya tiene el reemplazo (o la marca).
export const edits = {
  'src/web/lib/navigation.ts': [
    ["label: 'Scheduled'", "label: t('Scheduled')"],
    ["label: 'Channels'", "label: t('Channels')"],
    ["label: 'Usage'", "label: t('Usage')"],
    ["label: 'Vault'", "label: t('Vault')"],
  ],
  'src/web/components/sidebar.tsx': [
    ["'More than 99 unread messages'", "t('More than 99 unread messages')"],
    ["'Checking unread messages'", "t('Checking unread messages')"],
    ["'waiting for you'", "t('waiting for you')"],
    ["'Soul is working'", "t('Soul is working')"],
    ["'Switch to light theme'", "t('Switch to light theme')"],
    ["'Switch to dark theme'", "t('Switch to dark theme')"],
    ["'Light theme' : 'Dark theme'", "t('Light theme') : t('Dark theme')"],
    ['aria-label="Sidebar"', "aria-label={t('Sidebar')}"],
    ['aria-label="Main navigation"', "aria-label={t('Main navigation')}"],
    ['aria-label="Navigation menu"', "aria-label={t('Navigation menu')}"],
    ['aria-label="Sections"', "aria-label={t('Sections')}"],
    ['content="Settings"', "content={t('Settings')}"],
    ['aria-label="Settings"', "aria-label={t('Settings')}"],
    [
      '`${unreadCount} or more unread messages`',
      "t('{count} or more unread messages', { count: unreadCount })",
    ],
    [
      "`${unreadCount} unread ${unreadCount === 1 ? 'message' : 'messages'}`",
      "t(unreadCount === 1 ? '{count} unread message' : '{count} unread messages', {\n            count: unreadCount,\n          })",
    ],
    ['<span>Settings</span>', "<span>{t('Settings')}</span>"],
    [
      '<span className="nav-label">Settings</span>',
      '<span className="nav-label">{t(\'Settings\')}</span>',
    ],
    ['{item.label}', '{t(item.label)}'],
    [': item.label}', ': t(item.label)}'],
    [
      '      <div className="sidebar-bottom">\n',
      '      <div className="sidebar-bottom">\n        <LanguageToggle />\n',
      '<LanguageToggle />',
    ],
    [
      "import { Tooltip } from './tooltip';\n",
      "import { Tooltip } from './tooltip';\nimport { LanguageToggle } from './language-toggle';\n",
      "from './language-toggle'",
    ],
  ],
  'src/web/components/action-card.tsx': [
    ["'This can no longer be answered here.'", "t('This can no longer be answered here.')"],
    [
      "'Your answer could not be sent. Try again.'",
      "t('Your answer could not be sent. Try again.')",
    ],
    ["'Sending…'", "t('Sending…')"],
    ["'Working…'", "t('Working…')"],
    ["? 'Sent'", "? t('Sent')"],
    [": 'Done'", ": t('Done')"],
    ["? 'Cancelled'", "? t('Cancelled')"],
    ["'Not run'", "t('Not run')"],
    ["'Expired'", "t('Expired')"],
    ["? 'No' : 'Cancel')", "? 'No' : t('Cancel'))"],
    ["'Skip this step', 'Stop the task'", "t('Skip this step'), t('Stop the task')"],
    ["'Stopping…'", "t('Stopping…')"],
    ['aria-label="Your answer"', "aria-label={t('Your answer')}"],
    ["? 'Task stopped'", "? t('Task stopped')"],
    [
      'label="Waiting for a security code" title="Card security code"',
      "label={t('Waiting for a security code')} title={t('Card security code')}",
    ],
    [
      'Only the start is shown. The rest is included too.',
      "{t('Only the start is shown. The rest is included too.')}",
    ],
    ['May have run', "{t('May have run')}"],
    [
      "{app || 'The app'} didn’t confirm it, and Soul won’t retry it. Check {app || 'the app'}{' '}\n        before trying again.",
      "{app\n          ? t(\n              '{app} didn’t confirm it, and Soul won’t retry it. Check {app} before trying again.',\n              { app },\n            )\n          : t(\n              'The app didn’t confirm it, and Soul won’t retry it. Check the app before trying again.',\n            )}",
    ],
    ['onClick={() => void answer(true, verb)}', 'onClick={() => void answer(true, t(verb))}'],
    [
      '              {verb}\n            </Button>',
      '              {t(verb)}\n            </Button>',
    ],
    ['      title={approval.title}\n', '      title={t(approval.title)}\n'],
    [
      "? [approval.title, t('Skip this step'), t('Stop the task')]",
      "? [t(approval.title), t('Skip this step'), t('Stop the task')]",
    ],
    [
      '    : [approval.title, declineLabel(approval)];',
      '    : [t(approval.title), t(declineLabel(approval))];',
    ],
    [
      'Send the 3- or 4-digit code from your card by itself in the message box.',
      "{t('Send the 3- or 4-digit code from your card by itself in the message box.')}",
    ],
  ],
  'src/web/pages/onboarding/frame.tsx': [
    ["welcome: 'Welcome to Soul'", "welcome: t('Welcome to Soul')"],
    ["about: 'About you'", "about: t('About you')"],
    ["email: 'Connect your email'", "email: t('Connect your email')"],
    ["brain: 'Connect an AI provider'", "brain: t('Connect an AI provider')"],
    ["notifications: 'Notifications'", "notifications: t('Notifications')"],
    ["privacy: 'Help improve Soul'", "privacy: t('Help improve Soul')"],
    ["join: 'Stay up to date'", "join: t('Stay up to date')"],
    ['aria-label="Report bug"', "aria-label={t('Report bug')}"],
    [
      '`Step ${index + 1} of ${progressSteps.length}`',
      "t('Step {step} of {total}', {\n              step: index + 1,\n              total: progressSteps.length,\n            })",
    ],
    [
      '<span className="ob-header-label">Report bug</span>',
      '<span className="ob-header-label">{t(\'Report bug\')}</span>',
    ],
  ],
  'src/web/pages/onboarding/index.tsx': [
    ['title="Getting ready…"', "title={t('Getting ready…')}"],
    ['title="Setup needs another try."', "title={t('Setup needs another try.')}"],
    ['description="Your progress is saved."', "description={t('Your progress is saved.')}"],
    [
      "'Connect an AI provider' : 'Connect Gmail'",
      "t('Connect an AI provider') : t('Connect Gmail')",
    ],
    ["'Start chatting'", "t('Start chatting')"],
    ['onClick={retry}>\n            Try again', "onClick={retry}>\n            {t('Try again')}"],
  ],
  'src/web/pages/onboarding/motion.tsx': [
    ["'Soul is typing'", "t('Soul is typing')"],
    ["backLabel = 'Back'", "backLabel = t('Back')"],
    ["skipLabel = 'Skip for now'", "skipLabel = t('Skip for now')"],
    ["nextLabel = 'Continue'", "nextLabel = t('Continue')"],
  ],
  'src/web/pages/onboarding/steps/welcome.tsx': [
    ["title: 'Gets tasks done'", "title: t('Gets tasks done')"],
    [
      "'Soul uses your apps and its own browser to complete tasks.'",
      "t('Soul uses your apps and its own browser to complete tasks.')",
    ],
    ["title: 'Works proactively'", "title: t('Works proactively')"],
    [
      "'Soul works in a private workspace. Sign in with your AI provider or use your own key.'",
      "t(\n        'Soul works in a private workspace. Sign in with your AI provider or use your own key.',\n      )",
    ],
    ["title: 'Keeps you in control'", "title: t('Keeps you in control')"],
    [
      "'Soul asks you before taking potentially dangerous actions.'",
      "t('Soul asks you before taking potentially dangerous actions.')",
    ],
    ["actionLabel = 'Get started'", "actionLabel = t('Get started')"],
    [
      "`Turn on automatic preparation in ${appPages['/settings/notifications']} to get useful work from app changes, within a monthly allowance.`",
      "t(\n        'Turn on automatic preparation in {page} to get useful work from app changes, within a monthly allowance.',\n        { page: t(appPages['/settings/notifications']) },\n      )",
    ],
    [
      "`Runs on your ${local ? 'computer' : 'server'}`",
      "local ? t('Runs on your computer') : t('Runs on your server')",
    ],
    [
      'An assistant that takes work off your plate.',
      "{t('An assistant that takes work off your plate.')}",
    ],
    [
      'Please keep usage data on so the Soul team can see where I get stuck.',
      "{t('Please keep usage data on so the Soul team can see where I get stuck.')}",
    ],
    ['        Terms of Use\n', "        {t('Terms of Use')}\n"],
    ['        Privacy policy\n', "        {t('Privacy policy')}\n"],
    [
      '      This is a preview version of Soul Agent OS\n',
      "      {t('This is a preview version of Soul Agent OS')}\n",
    ],
  ],
  'src/web/pages/onboarding/steps/about.tsx': [
    ["'Where would you like my help?'", "t('Where would you like my help?')"],
    ["'What do you do?'", "t('What do you do?')"],
    ["'Who is it for?'", "t('Who is it for?')"],
    ["'How big is your company?'", "t('How big is your company?')"],
    [
      "'What would you like to take off your plate?'",
      "t('What would you like to take off your plate?')",
    ],
    ['aria-label="Edit answer"', "aria-label={t('Edit answer')}"],
    [
      "' I also share your answers with the Soul team to improve Soul. You can turn that off in Settings.'",
      "t(\n                      ' I also share your answers with the Soul team to improve Soul. You can turn that off in Settings.',\n                    )",
    ],
    ["' Pick as many as you like.'", "t(' Pick as many as you like.')"],
    ["?? 'Skipped'", "?? t('Skipped')"],
    ["'Retry sharing' : 'Not now'", "t('Retry sharing') : t('Not now')"],
    ["'Continue without retrying' : 'Continue'", "t('Continue without retrying') : t('Continue')"],
    [
      'return list.find((item) => item.id === id)?.label;',
      'const found = list.find((item) => item.id === id)?.label;\n  return found && t(found);',
      'return found && t(found)',
    ],
    ['{option.label}', '{t(option.label)}'],
    ['aria-label="Clear something else"', "aria-label={t('Clear something else')}"],
    ['aria-label="Something else"', "aria-label={t('Something else')}"],
    ['placeholder="Something else"', "placeholder={t('Something else')}"],
    ['        Something else\n', "        {t('Something else')}\n"],
    [
      '<strong>Tell me a bit about yourself so I can help from day one.</strong>',
      "<strong>{t('Tell me a bit about yourself so I can help from day one.')}</strong>",
    ],
  ],
  'src/web/pages/onboarding/steps/connection-preview.tsx': [
    [
      "'I’m here to take things off your plate. Connect your email and I’ll look through your recent messages to suggest a few tasks I can handle for you.'",
      "t(\n    'I’m here to take things off your plate. Connect your email and I’ll look through your recent messages to suggest a few tasks I can handle for you.',\n  )",
    ],
    ["'Connect via Composio'", "t('Connect via Composio')"],
    [
      "'Google or Microsoft will ask you to allow Composio, the service Soul uses to connect your apps.'",
      "t(\n    'Google or Microsoft will ask you to allow Composio, the service Soul uses to connect your apps.',\n  )",
    ],
  ],
  'src/web/pages/onboarding/steps/personal-connection.tsx': [
    ["'Couldn’t check your app connections.'", "t('Couldn’t check your app connections.')"],
    ["'Unavailable right now'", "t('Unavailable right now')"],
    [
      "`${reconnect ? 'Reconnect' : 'Connect'} ${name}${reconnect ? '' : ' via Composio'}`",
      "`${reconnect ? t('Reconnect') : t('Connect')} ${name}${reconnect ? '' : t(' via Composio')}`",
    ],
    ["'Try again'", "t('Try again')"],
    ["'Reconnect'\n", "t('Reconnect')\n"],
    [
      "`${kind === 'email' ? 'Email' : 'Calendar'} connections aren’t available right now.`",
      "kind === 'email'\n          ? t('Email connections aren’t available right now.')\n          : t('Calendar connections aren’t available right now.')",
    ],
    ['                      Manage\n', "                      {t('Manage')}\n"],
    ['Disconnection wasn’t confirmed.', "{t('Disconnection wasn’t confirmed.')}"],
    [
      "'Checking…' : 'Retry disconnection'",
      "t('Checking…')\n                        : t('Retry disconnection')",
    ],
    ['void reload()}>\n              Try again', "void reload()}>\n              {t('Try again')}"],
    [
      'skipLabel={`Continue without ${kind}`}',
      "skipLabel={kind === 'email' ? t('Continue without email') : t('Continue without calendar')}",
    ],
  ],
  'src/web/pages/onboarding/steps/brain.tsx': [
    ["'Your own server'", "t('Your own server')"],
    [
      "'Sign in with your ChatGPT Plus or Pro plan, no extra cost'",
      "t('Sign in with your ChatGPT Plus or Pro plan, no extra cost')",
    ],
    ["'Enter the server address first.'", "t('Enter the server address first.')"],
    ["'Fill in every field first.'", "t('Fill in every field first.')"],
    ["'Paste your API key first.'", "t('Paste your API key first.')"],
    [
      "'The connection couldn’t be completed. Try again.'",
      "t('The connection couldn’t be completed. Try again.')",
    ],
    [
      "{checking ? (saved ? 'Saving' : 'Connecting') : saved ? 'Save key' : 'Connect'}",
      "{checking ? (saved ? t('Saving') : t('Connecting')) : saved ? t('Save key') : t('Connect')}",
    ],
    ['placeholder="Paste the address here"', "placeholder={t('Paste the address here')}"],
    ['aria-label="Sign-in address"', "aria-label={t('Sign-in address')}"],
    [
      "'Ollama, LM Studio, vLLM or any OpenAI-compatible server.'",
      "t('Ollama, LM Studio, vLLM or any OpenAI-compatible server.')",
    ],
    [
      "'The address of your Bifrost gateway. I use its public price list to track spending.'",
      "t(\n              'The address of your Bifrost gateway. I use its public price list to track spending.',\n            )",
    ],
    ["? 'Sign in with ChatGPT'", "? t('Sign in with ChatGPT')"],
    ["? 'Sign in with Claude'", "? t('Sign in with Claude')"],
    [": 'Sign in to OpenRouter'", ": t('Sign in to OpenRouter')"],
    ["'Uses your ChatGPT Plus or Pro plan.'", "t('Uses your ChatGPT Plus or Pro plan.')"],
    [
      "'Creates a key for me and uses your OpenRouter credits.'",
      "t('Creates a key for me and uses your OpenRouter credits.')",
    ],
    [
      "{saved ? 'Key saved for ' : 'Connected to '}",
      "{saved ? t('Key saved for ') : t('Connected to ')}",
    ],
    [
      "'Load the models for this account to continue.'",
      "t('Load the models for this account to continue.')",
    ],
    ["'Choose the model I should use.'", "t('Choose the model I should use.')"],
    [
      "'No supported models are available for this account.'",
      "t('No supported models are available for this account.')",
    ],
    [
      "'Choose another model or continue with this one.'",
      "t('Choose another model or continue with this one.')",
    ],
    [
      "'I’ll finish checking in the background. You can continue.'",
      "t('I’ll finish checking in the background. You can continue.')",
    ],
    [
      "'I’ll use this model for every reply. You can change it any time.'",
      "t('I’ll use this model for every reply. You can change it any time.')",
    ],
    ["{choosing ? 'Model' : 'Using'}", "{choosing ? t('Model') : t('Using')}"],
    ["'Change server'", "t('Change server')"],
    ["'Use another API key'", "t('Use another API key')"],
    ["'Use another account'", "t('Use another account')"],
    [
      "'This model could not complete its last request.'",
      "t('This model could not complete its last request.')",
    ],
    ['"Search providers"', "{t('Search providers')}"],
    ['aria-label="AI providers"', "aria-label={t('AI providers')}"],
    ["? 'Key saved'", "? t('Key saved')"],
    ["'Connected'", "t('Connected')"],
    ["'Trying again…' : 'Try again'", "t('Trying again…') : t('Try again')"],
    [
      "'Add the connection again to keep using it.'",
      "t('Add the connection again to keep using it.')",
    ],
    ["'Sign in again to keep using it.'", "t('Sign in again to keep using it.')"],
    ['aria-label="All providers"', "aria-label={t('All providers')}"],
    ["'Keep current' : 'Back'", "t('Keep current') : t('Back')"],
    [
      "'Connecting through Claude Code. If it opens a sign-in page in your browser, finish there, then come back here.'",
      "t(\n              'Connecting through Claude Code. If it opens a sign-in page in your browser, finish there, then come back here.',\n            )",
    ],
    [
      ": 'Finish signing in, then come back here.'",
      ": t('Finish signing in, then come back here.')",
    ],
    ['        Cancel\n      </Button>', "        {t('Cancel')}\n      </Button>"],
    [
      '<summary>Sign-in page didn’t open?</summary>',
      "<summary>{t('Sign-in page didn’t open?')}</summary>",
    ],
    ['              Open it again\n', "              {t('Open it again')}\n"],
    [
      'or paste the address your browser ended up on.',
      "{t('or paste the address your browser ended up on.')}",
    ],
    [
      '              Finish\n            </Button>',
      "              {t('Finish')}\n            </Button>",
    ],
    ['        API key\n      </label>', "        {t('API key')}\n      </label>"],
    ['        Server address\n', "        {t('Server address')}\n"],
    [
      'This model also decides when I ask before acting. Small models can get that wrong.',
      "{t('This model also decides when I ask before acting. Small models can get that wrong.')}",
    ],
    ['          Use an API key instead\n', "          {t('Use an API key instead')}\n"],
    [
      '<span className="model-option-recommended">Recommended</span>',
      '<span className="model-option-recommended">{t(\'Recommended\')}</span>',
    ],
    ['          Load models\n', "          {t('Load models')}\n"],
    ['<summary>Provider details</summary>', "<summary>{t('Provider details')}</summary>"],
    ['        Use a different provider\n', "        {t('Use a different provider')}\n"],
    ['No providers match this search.', "{t('No providers match this search.')}"],
    [
      '<span className="ob-brain-provider-name">More providers</span>',
      '<span className="ob-brain-provider-name">{t(\'More providers\')}</span>',
    ],
    [
      'I work with most AI providers. Which one do you want me to use? You can change it later.',
      "{t(\n              'I work with most AI providers. Which one do you want me to use? You can change it later.',\n            )}",
    ],
    [
      '<p className="ob-brain-wait">Loading…</p>',
      '<p className="ob-brain-wait">{t(\'Loading…\')}</p>',
    ],
    [
      'API key <span className="ob-brain-optional">optional</span>',
      "{t('API key')} <span className=\"ob-brain-optional\">{t('optional')}</span>",
    ],
  ],
  'src/web/pages/onboarding/steps/notifications.tsx': [
    [
      "'Your morning brief is ready: 3 calls today, the first at 9:30 with Maya.'",
      "t('Your morning brief is ready: 3 calls today, the first at 9:30 with Maya.')",
    ],
    [
      "{choice.retry ? 'Try again' : 'Turn on notifications'}",
      "{choice.retry ? t('Try again') : t('Turn on notifications')}",
    ],
    [
      "{choice.on ? 'Notifications are on.' : 'No sound.'}",
      "{choice.on ? t('Notifications are on.') : t('No sound.')}",
    ],
    ['<span>now</span>', "<span>{t('now')}</span>"],
    [
      'I keep working when you step away, on longer tasks and the jobs you schedule. Can I let\n            you know when something’s ready?',
      "{t(\n              'I keep working when you step away, on longer tasks and the jobs you schedule. Can I let you know when something’s ready?',\n            )}",
    ],
    ['            Continue\n', "            {t('Continue')}\n"],
    ['              Not now\n', "              {t('Not now')}\n"],
    [
      "{choice.tab && ' Keep this tab open.'} Change it anytime in Settings.",
      "{choice.tab && t(' Keep this tab open.')} {t('Change it anytime in Settings.')}",
    ],
  ],
  'src/web/pages/onboarding/steps/privacy.tsx': [
    ["?? 'Continue'", "?? t('Continue')"],
    [
      'Will you help the Soul team make me better?',
      "{t('Will you help the Soul team make me better?')}",
    ],
    [
      'I can send our conversations, including what I read and do, to the Soul team at n8n so\n            they can see where I go wrong. I remove the personal details I can recognize first. Kept\n            14 days, never used to train AI.',
      "{t(\n              'I can send our conversations, including what I read and do, to the Soul team at n8n so they can see where I go wrong. I remove the personal details I can recognize first. Kept 14 days, never used to train AI.',\n            )}",
    ],
    [
      "{traces ? 'I also share' : 'I share'} basic usage data, including your About you choices\n            and the screens you open, but never your messages or screen recordings. You can turn it\n            off in Settings.",
      "{traces\n              ? t(\n                  'I also share basic usage data, including your About you choices and the screens you open, but never your messages or screen recordings. You can turn it off in Settings.',\n                )\n              : t(\n                  'I share basic usage data, including your About you choices and the screens you open, but never your messages or screen recordings. You can turn it off in Settings.',\n                )}",
    ],
    ['              Not now\n', "              {t('Not now')}\n"],
    ['              Share traces\n', "              {t('Share traces')}\n"],
  ],
  'src/web/pages/onboarding/steps/join.tsx': [
    ["'Enter a valid email address.'", "t('Enter a valid email address.')"],
    ["'Tick the box to sign up for updates.'", "t('Tick the box to sign up for updates.')"],
    ['placeholder="you@example.com"', "placeholder={t('you@example.com')}"],
    ["'Continue to chat'", "t('Continue to chat')"],
    ["?? 'Continue'", "?? t('Continue')"],
    [
      '<strong>Stay up to date.</strong> Leave your email for updates about Soul and other\n                n8n products.',
      "<strong>{t('Stay up to date.')}</strong>{' '}\n                {t('Leave your email for updates about Soul and other n8n products.')}",
    ],
    [
      '<>Join the Soul community on Discord or the forum.</>',
      "<>{t('Join the Soul community on Discord or the forum.')}</>",
    ],
    [
      'Use Report bug at the top of the chat for problems, ideas and feature requests.',
      "{t('Use Report bug at the top of the chat for problems, ideas and feature requests.')}",
    ],
    ['              Email address\n', "              {t('Email address')}\n"],
    ['                  Privacy policy\n', "                  {t('Privacy policy')}\n"],
    ['                    Try again\n', "                    {t('Try again')}\n"],
    [
      'Unsubscribe via the link in every email. Unlink your email from usage data at\n          privacy@n8n.io.',
      "{t(\n            'Unsubscribe via the link in every email. Unlink your email from usage data at privacy@n8n.io.',\n          )}",
    ],
    [
      '<span>Chat with the Soul team and community on Discord</span>',
      "<span>{t('Chat with the Soul team and community on Discord')}</span>",
    ],
    [
      '<span>Share ideas and help shape Soul on the forum</span>',
      "<span>{t('Share ideas and help shape Soul on the forum')}</span>",
    ],
  ],
  'src/web/pages/onboarding/steps/desktop-preferences.tsx': [
    ["'Soul couldn’t finish setup. Try again.'", "t('Soul couldn’t finish setup. Try again.')"],
    ['              Try again\n', "              {t('Try again')}\n"],
  ],
  'src/web/pages/artifacts.tsx': [
    [
      '{typeLabels[entry.type]} · Version {entry.version} ·',
      "{t(typeLabels[entry.type])} ·{' '}\n                    {t('Version {version}', { version: entry.version })} ·",
    ],
    ['title="Delete"', "title={t('Delete')}"],
    ['placeholder="Search"', "placeholder={t('Search')}"],
    ['aria-label="Search by title"', "aria-label={t('Search by title')}"],
    ['label="Sort"', "label={t('Sort')}"],
    ['title={`Sort: ${sortLabels[sort]}`}', "title={`${t('Sort')}: ${t(sortLabels[sort])}`}"],
    ['{sortLabels[item]}', '{t(sortLabels[item])}'],
    ['aria-label="Show one type"', "aria-label={t('Show one type')}"],
    ['{typeLabels[item]}', '{t(typeLabels[item])}'],
    ['<Loading label="Loading artifacts" />', "<Loading label={t('Loading artifacts')} />"],
    [
      '{search ? `Nothing matches “${search}”.` : `Nothing in ${typeLabels[type!]} yet.`}',
      "{search\n                  ? t('Nothing matches “{search}”.', { search })\n                  : t('Nothing in {type} yet.', { type: t(typeLabels[type!]) })}",
    ],
    ['>No artifacts yet<', ">{t('No artifacts yet')}<"],
    [
      '                  Every file Soul shares is kept here, with every version: pages, documents,\n                  presentations, spreadsheets and images.\n',
      "                  {t(\n                    'Every file Soul shares is kept here, with every version: pages, documents, presentations, spreadsheets and images.',\n                  )}\n",
    ],
  ],
  'src/web/components/page-title.tsx': [['{item.label}', '{t(item.label)}']],
};
