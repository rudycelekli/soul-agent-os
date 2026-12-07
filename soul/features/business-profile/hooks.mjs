export function applyBusinessProfileHooks(edit) {
  const businessActionsLine = 'export const businessActions = [';
  const businessActions = `${businessActionsLine}
  'business_profile_get',
  'business_profile_update',
  'business_profile_add_photo',
  'business_profile_copy_photos',
  'business_dashboard_get',
  'business_dashboard_update',
] as const;

`;
  const businessToolLine = '  business: defineTool(';
  const businessTool = `${businessToolLine}
    'business',
    "The owner's business profile, photos and Business dashboard. Read the business-profile skill first.\\nbusiness_profile_get {} reads the business profile, its revision, sources and photos. business_profile_update {revision, changes:{path:value|null}, urls?:{path:url}} proposes changes to the revision you read; each path is section.field, such as identity.name or contact.phone; legal fields need the url of the page they came from. business_profile_add_photo {workspaceFile, caption?, album?, sourceUrl?} adds an image from the workspace to the gallery; album is premises, products, team, events or other. business_profile_copy_photos {ids} copies up to 10 gallery photos into the workspace so you can view or edit them. Never invent details; leave a field empty when no page states it.\\nbusiness_dashboard_get {} reads the dashboard layout, its revision and the catalog of cards with one line each. business_dashboard_update {revision, widgets:[{id, size:small|wide}]} proposes a new layout to the revision you read: cards in order, ids only from the catalog, each once.",
    Type.Object({
      action: literals(businessActions),
      args: Type.Record(Type.String(), Type.Unknown()),
    }),
  ),
`;
  const peopleActions =
    "  'business_profile_people_get',\n  'business_profile_person_save',\n  'business_profile_person_remove',\n";
  const peopleToolText =
    '\\nbusiness_profile_people_get {kind?:member|contact} reads the team and contacts, each with its revision. business_profile_person_save {id?, revision?, person:{name, kind?, jobTitle?, role?:owner|approver|collaborator|none, approves?:[payments|posts|customer_messages|supplier_purchases|calendar], phone?, whatsapp?, telegram?, email?, chatAccess?, tags?, notes?}} proposes a new person, or the whole new details of the person and revision you read. business_profile_person_remove {id, revision} proposes removing one. Only owners and approvers approve categories; chatAccess needs a role and a WhatsApp or Telegram.';
  const teamSettingsAction = "  'business_profile_team_settings_save',\n";
  const teamSettingsText =
    ' business_profile_team_settings_save {restrictToAllowlist} proposes what Soul does with WhatsApp or Telegram numbers outside the team: false, no reply (default); true, a generic reply with no business data. The team members with chatAccess are the allowlist.';
  const teamSettingsTitle =
    "  ['NOD_business_profile_team_settings_save', 'Change who can write to Soul'],\n";
  const teamSettingsTarget = `    if (action === 'NOD_business_profile_team_settings_save')
      return args.restrictToAllowlist
        ? 'generic reply to unknown numbers'
        : 'no reply to unknown numbers';
`;
  const teamSettingsSetting = "  'NOD_business_profile_team_settings_save',\n";
  const businessBindLine = '    bind(toolDefinitions.business, async (p) =>';
  const businessBind = `${businessBindLine} confirm(await context.manage(p.action, p.args))),
`;
  const presentationTitles =
    "  ['NOD_business_profile_update', 'Update the business profile'],\n  ['NOD_business_profile_add_photo', 'Add a business photo'],\n";
  const peopleTitles =
    "  ['NOD_business_profile_person_save', 'Save a person in the business'],\n  ['NOD_business_profile_person_remove', 'Remove a person from the business'],\n";
  const presentationTarget = `    if (action === 'NOD_business_profile_update')
      return Object.keys((args.changes ?? {}) as Record<string, unknown>).join(', ');
    if (action === 'NOD_business_profile_add_photo')
      return typeof args.caption === 'string' && args.caption.trim()
        ? quoted(args.caption.trim())
        : 'photo';
`;
  const peopleTarget = `    if (
      action === 'NOD_business_profile_person_save' ||
      action === 'NOD_business_profile_person_remove'
    )
      return typeof details?.person === 'string' ? quoted(details.person) : 'person';
`;
  const dashboardTitle = "  ['NOD_business_dashboard_update', 'Update the business dashboard'],\n";
  const dashboardTarget = `    if (action === 'NOD_business_dashboard_update')
      return (
        (layoutSchema.shape.widgets.safeParse(args.widgets).data ?? [])
          .map(({ id, size }) => \`\${widgetCatalog[id].title}\${size === 'wide' ? ' (wide)' : ''}\`)
          .join(', ') || 'no cards'
      );
`;
  const presentationImport =
    "import { layoutSchema, widgetCatalog } from '../shared/business-dashboard.ts';";
  const importLine = "import { createBusinessProfile } from './business-profile.ts';";
  const createLine = '  const businessProfile = createBusinessProfile({ pool, ownerId, memory });';
  const routesLine = '  businessProfile.registerRoutes(app);';
  const agentImportLine = "import { createBusinessAgent } from './business-profile-agent.ts';";
  const agentLine = '  const businessAgent = createBusinessAgent({';
  const agentCreate = `${agentLine}
    profile: businessProfile,
    trust: () => trust,
    approvals: () => approvals,
    readWorkspaceFile: (turn, path, maxBytes) =>
      workspace.readArtifact(turn.threadId, path, maxBytes, 'attachment'),
    writeWorkspaceFile: (turn, path, bytes) => workspace.writeArtifact(turn.threadId, path, bytes),
  });
`;
  const agentExecute =
    '                      ? businessDashboardAgent.execute(action, args, client)\n';
  const agentExecuteCall = `            : action === 'NOD_limits_update' || action.startsWith('NOD_business_')
              ? withTurnLock(turnLock, (client) =>
                  action === 'NOD_limits_update'
                    ? ledger.setLimits(args, 'agent', client)
                    : action.startsWith('NOD_business_dashboard_')
${agentExecute}                      : businessAgent.execute(action, args, provenance, client),
                )
`;
  const dashboardAgentImportLine =
    "import { createBusinessDashboardAgent } from './business-dashboard-agent.ts';";
  const dashboardAgentLine = '  const businessDashboardAgent = createBusinessDashboardAgent({';
  const dashboardAgentCreate = `${dashboardAgentLine}
    dashboard: businessDashboard,
    trust: () => trust,
    approvals: () => approvals,
  });
`;
  // Nod moved manage actions to turn-manage.ts. Business actions are routed here first.
  const agentRequestMarker =
    'return businessAgent.request(action, args, { turn, provenance, signal, admit });';
  const manageWrapper = `      manage: ((
        manage: ReturnType<typeof createTurnManage>,
      ): ReturnType<typeof createTurnManage> =>
        async (turn, action, args, input) => {
          const { admit, signal, ...provenance } = input;
          if (action.startsWith('business_profile_'))
            ${agentRequestMarker}
          if (action.startsWith('business_dashboard_'))
            return businessDashboardAgent.request(action, args, { turn, provenance, signal, admit });
          return manage(turn, action, args, input);
        })(createTurnManage({
`;
  const dashboardImportLine = "import { createBusinessDashboard } from './business-dashboard.ts';";
  const dashboardLine = '  const businessDashboard = createBusinessDashboard({';
  const dashboardCreate = `${dashboardLine}
    pool,
    ownerId,
    profile: businessProfile,
    sources: {
      openTasks: async () => {
        const [list, done] = await Promise.all([
          tasks.read(),
          pool.query<{ count: number }>(
            "SELECT count(*)::int AS count FROM tasks WHERE owner_id=$1 AND state='done' AND closed_at>now()-interval '7 days'",
            [ownerId],
          ),
        ]);
        const open = list.filter((task) => task.status !== 'done' && task.status !== 'cancelled');
        return {
          open: open.length,
          waiting: open.filter((task) => task.status === 'needs_you').length,
          doneLast7Days: done.rows[0]?.count ?? 0,
        };
      },
      schedules: async () => {
        const active = (await personal.listSchedules()).filter((schedule) => schedule.enabled);
        const next = active
          .flatMap((schedule) =>
            schedule.nextRun ? [{ title: schedule.title, at: schedule.nextRun }] : [],
          )
          .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
        return { active: active.length, next: next ?? null };
      },
      approvals: async () => {
        const { rows } = await pool.query<{ count: number }>(
          \`SELECT count(*)::int AS count FROM approvals a
           JOIN turns u ON u.id=a.turn_id AND u.owner_id=a.owner_id
           WHERE a.owner_id=$1 AND a.status='pending' AND u.status IN ('running','waiting')\`,
          [ownerId],
        );
        return { pending: rows[0]?.count ?? 0 };
      },
      spend: async () => {
        const view = await ledger.read();
        return { monthUsd: view.month.spentUsd, limitUsd: view.limit?.monthlyUsd ?? null };
      },
      activity: async (limit) =>
        (await ledger.within({}, limit)).entries.map(({ at, title, source }) => ({
          at,
          title,
          source,
        })),
      scheduleTitles: async () =>
        (await personal.listSchedules()).map(({ id, title, enabled }) => ({ id, title, enabled })),
    },
  });
  await businessDashboard.initialize();
`;
  const dashboardRoutesLine = '  businessDashboard.registerRoutes(app);';
  const peopleImportLine = "import { createBusinessPeople } from './business-people.ts';";
  const peopleLine = '  const businessPeople = createBusinessPeople({ pool, ownerId });';
  const peopleRoutesLine = '  businessPeople.registerRoutes(app);';
  const mcpImportLine = "import { createBusinessMcp } from './business-mcp.ts';";
  const mcpProviderImportLine = "import { serveBusinessMcp } from '../providers/business-mcp.ts';";
  const mcpLine = '  const businessMcp = createBusinessMcp({';
  const mcpCreate = `${mcpLine}
    pool,
    ownerId,
    profile: businessProfile,
    people: businessPeople,
    serve: serveBusinessMcp,
  });
  await businessMcp.initialize();
`;
  const mcpRoutesLine = '  businessMcp.registerRoutes(app);';
  const agentValidate = `      if (action.startsWith('NOD_business_profile_')) businessAgent.validate(action, args);
      else if (action.startsWith('NOD_business_dashboard_'))
        businessDashboardAgent.validate(action, args);
`;
  edit('src/runtime/tools.ts', [
    [
      'export const nodActions = [\n',
      `${businessActions}export const nodActions = [\n`,
      businessActionsLine,
    ],
    ['  task: defineTool(\n', `${businessTool}  task: defineTool(\n`, businessToolLine],
    [
      '    bind(toolDefinitions.task, async (p) => {\n',
      `${businessBind}    bind(toolDefinitions.task, async (p) => {\n`,
      businessBindLine,
    ],
    [
      "  'business_profile_copy_photos',\n",
      `  'business_profile_copy_photos',\n${peopleActions}`,
      peopleActions,
    ],
    [
      'so you can view or edit them.',
      `so you can view or edit them.${peopleToolText}`,
      peopleToolText,
    ],
    [peopleActions, `${peopleActions}${teamSettingsAction}`, teamSettingsAction],
    [peopleToolText, `${peopleToolText}${teamSettingsText}`, teamSettingsText],
  ]);
  edit('src/runtime/index.ts', [
    [
      "const parallelTools = new Set([\n  'nod',\n",
      "const parallelTools = new Set([\n  'nod',\n  'business',\n",
      "const parallelTools = new Set([\n  'nod',\n  'business',\n",
    ],
    [
      "  'memory',\n  'nod',\n  'skills',\n  'read_source',\n",
      "  'memory',\n  'nod',\n  'business',\n  'skills',\n  'read_source',\n",
      "  'nod',\n  'business',\n  'skills',\n",
    ],
  ]);
  edit('src/server/action-presentation.ts', [
    [
      "  ['NOD_limits_update', 'Change spending limits'],\n",
      `${presentationTitles}  ['NOD_limits_update', 'Change spending limits'],\n`,
      presentationTitles,
    ],
    [
      "    if (action === 'NOD_limits_update')\n      return [\n",
      `${presentationTarget}    if (action === 'NOD_limits_update')\n      return [\n`,
      presentationTarget,
    ],
    [
      "  ['NOD_limits_update', 'Change spending limits'],\n",
      `${dashboardTitle}  ['NOD_limits_update', 'Change spending limits'],\n`,
      dashboardTitle,
    ],
    [
      "    if (action === 'NOD_limits_update')\n      return [\n",
      `${dashboardTarget}    if (action === 'NOD_limits_update')\n      return [\n`,
      dashboardTarget,
    ],
    [
      "import { z } from 'zod';\n",
      `import { z } from 'zod';\n${presentationImport}\n`,
      presentationImport,
    ],
    [
      "  ['NOD_limits_update', 'Change spending limits'],\n",
      `${peopleTitles}  ['NOD_limits_update', 'Change spending limits'],\n`,
      peopleTitles,
    ],
    [
      "    if (action === 'NOD_limits_update')\n      return [\n",
      `${peopleTarget}    if (action === 'NOD_limits_update')\n      return [\n`,
      peopleTarget,
    ],
    [peopleTitles, `${peopleTitles}${teamSettingsTitle}`, teamSettingsTitle],
    [peopleTarget, `${peopleTarget}${teamSettingsTarget}`, teamSettingsTarget],
  ]);
  edit('src/server/composition.ts', [
    [
      "import { createPostgresObjectStore } from './object-storage.ts';\n",
      `import { createPostgresObjectStore } from './object-storage.ts';\n${importLine}\n`,
      importLine,
    ],
    [
      "import { createPostgresObjectStore } from './object-storage.ts';\n",
      `import { createPostgresObjectStore } from './object-storage.ts';\n${agentImportLine}\n`,
      agentImportLine,
    ],
    [
      "import { createPostgresObjectStore } from './object-storage.ts';\n",
      `import { createPostgresObjectStore } from './object-storage.ts';\n${dashboardImportLine}\n`,
      dashboardImportLine,
    ],
    [
      "import { createPostgresObjectStore } from './object-storage.ts';\n",
      `import { createPostgresObjectStore } from './object-storage.ts';\n${dashboardAgentImportLine}\n`,
      dashboardAgentImportLine,
    ],
    [
      '  const onboardingProfile = createOnboardingProfile({\n',
      `${createLine}\n  await businessProfile.initialize();\n  const onboardingProfile = createOnboardingProfile({\n`,
      createLine,
    ],
    [
      '  await businessProfile.initialize();\n',
      `  await businessProfile.initialize();\n${agentCreate}`,
      agentLine,
    ],
    [
      "import { createPostgresObjectStore } from './object-storage.ts';\n",
      `import { createPostgresObjectStore } from './object-storage.ts';\n${peopleImportLine}\n`,
      peopleImportLine,
    ],
    [
      `${agentLine}\n    profile: businessProfile,\n`,
      `${agentLine}\n    profile: businessProfile,\n    people: businessPeople,\n`,
      '    people: businessPeople,\n',
    ],
    [
      `${agentLine}\n`,
      `${peopleLine}\n  await businessPeople.initialize();\n${agentLine}\n`,
      peopleLine,
    ],
    [
      '  const onboardingProfile = createOnboardingProfile({\n',
      `${dashboardCreate}  const onboardingProfile = createOnboardingProfile({\n`,
      dashboardLine,
    ],
    [
      '  const onboardingProfile = createOnboardingProfile({\n',
      `${dashboardAgentCreate}  const onboardingProfile = createOnboardingProfile({\n`,
      dashboardAgentLine,
    ],
    [
      /      manage: createTurnManage\(\{\n([\s\S]*?)\n      \}\),\n/,
      `${manageWrapper}$1\n      })),\n`,
      agentRequestMarker,
    ],
    [
      "            : action === 'NOD_limits_update'\n              ? withTurnLock(turnLock, (client) => ledger.setLimits(args, 'agent', client))\n",
      agentExecuteCall,
      agentExecute,
    ],
    [
      "      if (action === 'NOD_limits_update') limitsInput.parse(args);\n",
      `${agentValidate}      else if (action === 'NOD_limits_update') limitsInput.parse(args);\n`,
      agentValidate,
    ],
    [
      '  onboardingProfile.registerRoutes(app);\n',
      `  onboardingProfile.registerRoutes(app);\n${routesLine}\n`,
      routesLine,
    ],
    [
      '  onboardingProfile.registerRoutes(app);\n',
      `  onboardingProfile.registerRoutes(app);\n${dashboardRoutesLine}\n`,
      dashboardRoutesLine,
    ],
    [
      '  onboardingProfile.registerRoutes(app);\n',
      `  onboardingProfile.registerRoutes(app);\n${peopleRoutesLine}\n`,
      peopleRoutesLine,
    ],
    [
      "import { createPostgresObjectStore } from './object-storage.ts';\n",
      `import { createPostgresObjectStore } from './object-storage.ts';\n${mcpImportLine}\n${mcpProviderImportLine}\n`,
      mcpImportLine,
    ],
    [
      '  await businessPeople.initialize();\n',
      `  await businessPeople.initialize();\n${mcpCreate}`,
      mcpLine,
    ],
    [
      '  onboardingProfile.registerRoutes(app);\n',
      `  onboardingProfile.registerRoutes(app);\n${mcpRoutesLine}\n`,
      mcpRoutesLine,
    ],
  ]);
  const settingsActions =
    "  'NOD_business_profile_update',\n  'NOD_business_profile_add_photo',\n  'NOD_business_dashboard_update',\n";
  const peopleSettings =
    "  'NOD_business_profile_person_save',\n  'NOD_business_profile_person_remove',\n";
  edit('src/server/trust-basis.ts', [
    [
      "  'NOD_schedule_cancel',\n  'NOD_limits_update',\n  'NOD_bug_report_send',\n",
      `  'NOD_schedule_cancel',\n${settingsActions}  'NOD_limits_update',\n  'NOD_bug_report_send',\n`,
      settingsActions,
    ],
    [
      "  'NOD_business_dashboard_update',\n",
      `  'NOD_business_dashboard_update',\n${peopleSettings}`,
      peopleSettings,
    ],
    [peopleSettings, `${peopleSettings}${teamSettingsSetting}`, teamSettingsSetting],
  ]);
  edit('src/server/trust-jev.ts', [
    [
      "  'NOD_schedule_cancel',\n  'NOD_limits_update',\n  'NOD_notification_preferences_update',\n",
      `  'NOD_schedule_cancel',\n${settingsActions}  'NOD_limits_update',\n  'NOD_notification_preferences_update',\n`,
      settingsActions,
    ],
    [
      "  'NOD_business_dashboard_update',\n",
      `  'NOD_business_dashboard_update',\n${peopleSettings}`,
      peopleSettings,
    ],
    [peopleSettings, `${peopleSettings}${teamSettingsSetting}`, teamSettingsSetting],
  ]);
  const businessPage = '  "/business": "Business",\n';
  edit('src/shared/app-pages.json', [
    ['  "/": "Chat",\n', `  "/": "Chat",\n${businessPage}`, businessPage],
  ]);
  const navigationImport = "import { Building2 } from 'lucide-react';";
  const businessItem = "  { path: '/business', label: 'Business', key: '2', icon: Building2 },";
  edit('src/web/lib/navigation.ts', [
    [
      /^(import \{[^}]*\} from '\.\.\/components\/icons';\n)/,
      `$1${navigationImport}\n`,
      navigationImport,
    ],
    [
      "  { path: '/tasks', label: 'Scheduled', key: '2', icon: CalendarClock },\n  { path: '/apps', label: 'Apps', key: '3', icon: Blocks },\n  { path: '/channels', label: 'Channels', key: '4', icon: Send },\n  { path: '/usage', label: 'Usage', key: '5', icon: Gauge },\n  { path: '/vault', label: 'Vault', key: '6', icon: Vault },\n",
      `${businessItem}\n  { path: '/tasks', label: 'Scheduled', key: '3', icon: CalendarClock },\n  { path: '/apps', label: 'Apps', key: '4', icon: Blocks },\n  { path: '/channels', label: 'Channels', key: '5', icon: Send },\n  { path: '/usage', label: 'Usage', key: '6', icon: Gauge },\n  { path: '/vault', label: 'Vault', key: '7', icon: Vault },\n`,
      businessItem,
    ],
  ]);
  const appImport =
    "const Business = lazy(() => import('./pages/business-hub').then((m) => ({ default: m.Business })));";
  const appRoute = "{path === '/business' && <Business onAsk={askInChat} />}";
  edit('src/web/app.tsx', [
    [
      "const Apps = lazy(() => import('./pages/apps').then((m) => ({ default: m.Apps })));\n",
      `const Apps = lazy(() => import('./pages/apps').then((m) => ({ default: m.Apps })));\n${appImport}\n`,
      "'./pages/business-hub'",
    ],
    [
      "            {path === '/apps' && (\n",
      `            ${appRoute}\n            {path === '/apps' && (\n`,
      appRoute,
    ],
  ]);
  const cssImport = "import './pages/business.css';";
  edit('src/web/main.tsx', [
    ["import './soul-theme.css';\n", `${cssImport}\nimport './soul-theme.css';\n`, cssImport],
  ]);
}
