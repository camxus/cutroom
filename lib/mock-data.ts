import type {
  Asset,
  Job,
  JobStatus,
  Person,
  Priority,
  Revision,
  Workspace,
} from './types'

export const MANAGER: Person = { name: 'Alex Morgan', email: 'alex@cutroom.studio' }

export const DEMO_CLIENTS: Person[] = [
  { name: 'Priya Shah', email: 'priya@northwind.co' },
  { name: 'Jordan Lee', email: 'jordan@orbitlabs.io' },
]

const GTV = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample'
const VIDEOS = {
  blazes: `${GTV}/ForBiggerBlazes.mp4`,
  escapes: `${GTV}/ForBiggerEscapes.mp4`,
  fun: `${GTV}/ForBiggerFun.mp4`,
  joyrides: `${GTV}/ForBiggerJoyrides.mp4`,
  meltdowns: `${GTV}/ForBiggerMeltdowns.mp4`,
}

const BRAND_GUIDE = `Northwind Coffee — Brand Guidelines v4

1. Logo usage
Always place the wordmark on Navy (#1B2A41) or Oat (#F3EEE6). Keep clear space equal to the height of the "N". Never stretch, outline or recolor the mark.

2. Motion
Logo animates in over 18 frames with an ease-out curve. End cards hold for a minimum of 2 seconds. Supers fade, never slide.

3. Typography
Headlines in Northwind Grotesk Bold, sentence case. Supers in Grotesk Medium at 64px on 1080p.

4. Music
Use only tracks from the approved library. Duck music −12 dB under VO.

5. Color grade
Warm highlights, neutral shadows. Avoid teal-orange looks.`

const SCRIPT = `HERO SPOT — 30s — v3

00:00  Wide: morning light through the Capitol Hill window.
       SUPER: "Spring is brewing."
00:04  CU: espresso pull, crema.
00:08  Barista pours rosette. Slow-mo 120fps.
00:14  Customer takes first sip, smiles.
       VO: "New seasonal drinks, made the way you like them."
00:22  Product lineup: Lavender Oat Latte, Honey Cold Brew.
00:27  END CARD — logo + "Available March 3".`

const FEEDBACK = `Client feedback — Rev 1

• Open on the window shot, not the espresso.
• Music feels too slow in the first 8s — try the alt track.
• Product names need to match the menu exactly ("Lavender Oat Latte").
• End card: add "Available March 3".`

function asset(a: Partial<Asset> & Pick<Asset, 'id' | 'workspaceId' | 'name' | 'kind' | 'scope'>): Asset {
  return {
    url: '',
    uploadedBy: MANAGER.name,
    uploadedAt: '2026-12-02T10:00:00Z',
    ...a,
  }
}

interface JobSeed {
  n: number
  title: string
  description: string
  status: JobStatus
  priority: Priority
  due: string
  revision: number
  assetIds?: string[]
  createdBy?: string
  createdByRole?: 'manager' | 'client'
  createdAt?: string
  revisions?: Revision[]
  override?: Job['limitOverride']
  extraGranted?: number
  extraRequest?: Job['extraRequest']
}

function buildJobs(ws: Pick<Workspace, 'id' | 'key'>, seeds: JobSeed[]): Job[] {
  return seeds.map((s) => {
    const createdAt = s.createdAt ?? '2026-11-20T09:00:00Z'
    const createdBy = s.createdBy ?? MANAGER.name
    const activity = [
      {
        id: `act_${ws.key}_${s.n}_c`,
        at: createdAt,
        by: createdBy,
        text:
          s.createdByRole === 'client'
            ? 'requested this job'
            : 'created this job',
      },
      ...(s.revisions ?? []).flatMap((r) => [
        {
          id: `act_${ws.key}_${s.n}_r${r.number}`,
          at: r.submittedAt,
          by: r.submittedBy,
          text: `submitted Rev ${r.number} for review`,
        },
        ...(r.decision
          ? [
              {
                id: `act_${ws.key}_${s.n}_d${r.number}`,
                at: r.decision.at,
                by: r.decision.by,
                text:
                  r.decision.type === 'approved'
                    ? `approved Rev ${r.number}`
                    : `requested changes on Rev ${r.number}: "${r.decision.note}"`,
              },
            ]
          : []),
      ]),
    ].sort((a, b) => b.at.localeCompare(a.at))
    return {
      id: `job_${ws.key.toLowerCase()}_${s.n}`,
      workspaceId: ws.id,
      key: `${ws.key}-${s.n}`,
      title: s.title,
      description: s.description,
      status: s.status,
      priority: s.priority,
      dueDate: s.due,
      createdBy,
      createdByRole: s.createdByRole ?? 'manager',
      createdAt,
      updatedAt: activity[0]?.at ?? createdAt,
      assignee: s.status === 'requested' ? undefined : MANAGER.name,
      revision: s.revision,
      limitOverride: s.override ?? null,
      extraGranted: s.extraGranted ?? 0,
      extraRequest: s.extraRequest,
      assetIds: s.assetIds ?? [],
      revisions: s.revisions ?? [],
      activity,
    }
  })
}

function deliverable(
  wsId: string,
  jobKey: string,
  jobN: number,
  rev: number,
  name: string,
  url: string,
  poster: string,
  at: string,
  extra: Partial<Asset> = {}
): Asset {
  return asset({
    id: `del_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    workspaceId: wsId,
    scope: 'deliverable',
    jobId: `job_${jobKey.toLowerCase()}_${jobN}`,
    revision: rev,
    name,
    kind: 'video',
    url,
    poster,
    mime: 'video/mp4',
    sizeBytes: 180_000_000 + name.length * 3_100_000,
    durationSec: 30,
    uploadedAt: at,
    ...extra,
  })
}

/* ---------------- Northwind Coffee ---------------- */
const NWC = { id: 'ws_nwc', key: 'NWC' }

const nwcAssets: Asset[] = [
  asset({ id: 'm_nwc_logo', workspaceId: NWC.id, scope: 'master', category: 'Logos', name: 'northwind-product-hero.png', kind: 'photo', url: '/media/coffee-bag.png', sizeBytes: 2_400_000, mime: 'image/png' }),
  asset({ id: 'm_nwc_store', workspaceId: NWC.id, scope: 'master', category: 'Photography', name: 'capitol-hill-storefront.png', kind: 'photo', url: '/media/storefront.png', sizeBytes: 3_100_000, mime: 'image/png' }),
  asset({ id: 'm_nwc_intro', workspaceId: NWC.id, scope: 'master', category: 'Intros', name: 'northwind-intro-sting-5s.mp4', kind: 'video', url: VIDEOS.blazes, poster: '/media/coffee-pour.png', sizeBytes: 42_000_000, durationSec: 15, mime: 'video/mp4' }),
  asset({ id: 'm_nwc_music', workspaceId: NWC.id, scope: 'master', category: 'Music', name: 'Licensed track — Morning Light', kind: 'link', url: 'https://artlist.io/song/morning-light', linkProvider: 'artlist.io' }),
  asset({ id: 'm_nwc_audio', workspaceId: NWC.id, scope: 'master', category: 'Music', name: 'sample-track.wav', kind: 'audio', url: '/media/sample-track.wav', durationSec: 30, sizeBytes: 480_044, mime: 'audio/wav' }),
  asset({ id: 'm_nwc_guide', workspaceId: NWC.id, scope: 'master', category: 'Brand guides', name: 'northwind-brand-guidelines-v4.pdf', kind: 'document', excerpt: BRAND_GUIDE, pages: 24, sizeBytes: 8_800_000, mime: 'application/pdf' }),
  asset({ id: 'm_nwc_lowerthirds', workspaceId: NWC.id, scope: 'master', category: 'Templates', name: 'Lower thirds template (Premiere)', kind: 'link', url: 'https://www.dropbox.com/s/northwind-lower-thirds', linkProvider: 'Dropbox' }),

  asset({ id: 'a_nwc_1_script', workspaceId: NWC.id, scope: 'job', name: 'hero-spot-script-v3.docx', kind: 'document', excerpt: SCRIPT, pages: 2, sizeBytes: 48_000, uploadedBy: 'Priya Shah', uploadedAt: '2026-11-21T15:00:00Z' }),
  asset({ id: 'a_nwc_1_raw', workspaceId: NWC.id, scope: 'job', name: 'A001_C014_espresso_pull.mov', kind: 'video', url: VIDEOS.escapes, poster: '/media/coffee-pour.png', sizeBytes: 2_100_000_000, durationSec: 15, uploadedBy: 'Priya Shah', uploadedAt: '2026-11-21T15:05:00Z' }),
  asset({ id: 'a_nwc_1_drive', workspaceId: NWC.id, scope: 'job', name: 'Raw footage — Day 1 (Drive)', kind: 'link', url: 'https://drive.google.com/drive/folders/northwind-day1', linkProvider: 'Google Drive', uploadedBy: 'Priya Shah', uploadedAt: '2026-11-21T15:10:00Z' }),
  asset({ id: 'a_nwc_1_feedback', workspaceId: NWC.id, scope: 'job', name: 'rev1-feedback-notes.txt', kind: 'document', excerpt: FEEDBACK, pages: 1, sizeBytes: 2_000, uploadedBy: 'Priya Shah', uploadedAt: '2026-12-08T17:00:00Z' }),
  asset({ id: 'a_nwc_2_portrait', workspaceId: NWC.id, scope: 'job', name: 'barista-reference.png', kind: 'photo', url: '/media/coffee-pour.png', sizeBytes: 1_900_000, uploadedBy: 'Priya Shah' }),
  asset({ id: 'a_nwc_4_ref', workspaceId: NWC.id, scope: 'job', name: 'Gift card animation reference', kind: 'link', url: 'https://www.youtube.com/watch?v=holiday-ref', linkProvider: 'YouTube' }),
  asset({ id: 'a_nwc_3_bts', workspaceId: NWC.id, scope: 'job', name: 'bottling-line-wide.mp4', kind: 'video', url: VIDEOS.fun, poster: '/media/coffee-bag.png', sizeBytes: 890_000_000, durationSec: 60 }),

  deliverable(NWC.id, 'NWC', 1, 1, 'NWC-hero-30s_rev1.mp4', VIDEOS.blazes, '/media/coffee-pour.png', '2026-12-05T18:00:00Z'),
  deliverable(NWC.id, 'NWC', 1, 2, 'NWC-hero-30s_rev2.mp4', VIDEOS.escapes, '/media/coffee-pour.png', '2026-12-15T18:00:00Z'),
  deliverable(NWC.id, 'NWC', 1, 2, 'NWC-hero-30s_rev2_captions.srt', '', '', '2026-12-15T18:02:00Z', { kind: 'document', excerpt: '1\n00:00:00,000 --> 00:00:03,500\nSpring is brewing.\n\n2\n00:00:14,000 --> 00:00:21,000\nNew seasonal drinks, made the way you like them.', sizeBytes: 1_200, durationSec: undefined, mime: 'text/plain', poster: undefined }),
  deliverable(NWC.id, 'NWC', 2, 1, 'NWC-barista-portraits_rev1.mp4', VIDEOS.fun, '/media/coffee-pour.png', '2026-12-09T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 3, 1, 'NWC-coldbrew-bts_rev1.mp4', VIDEOS.joyrides, '/media/coffee-bag.png', '2026-11-30T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 3, 2, 'NWC-coldbrew-bts_rev2_FINAL.mp4', VIDEOS.meltdowns, '/media/coffee-bag.png', '2026-12-06T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 3, 2, 'coldbrew-bts-thumbnail.png', '/media/coffee-bag.png', '', '2026-12-06T12:05:00Z', { kind: 'photo', mime: 'image/png', sizeBytes: 1_400_000, durationSec: undefined, poster: undefined }),
  deliverable(NWC.id, 'NWC', 4, 1, 'NWC-giftcard-15s_rev1.mp4', VIDEOS.joyrides, '/media/coffee-bag.png', '2026-12-03T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 4, 2, 'NWC-giftcard-15s_rev2.mp4', VIDEOS.meltdowns, '/media/coffee-bag.png', '2026-12-10T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 4, 3, 'NWC-giftcard-15s_rev3.mp4', VIDEOS.blazes, '/media/coffee-bag.png', '2026-12-17T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 6, 1, 'NWC-reels-9x16_rev1.mp4', VIDEOS.fun, '/media/storefront.png', '2026-12-11T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 8, 1, 'NWC-loyalty-tutorial_rev1.mp4', VIDEOS.escapes, '/media/coffee-bag.png', '2026-12-18T12:00:00Z'),
  deliverable(NWC.id, 'NWC', 9, 1, 'NWC-latte-slowmo_rev1.mp4', VIDEOS.blazes, '/media/coffee-pour.png', '2026-11-28T12:00:00Z'),
]

const rev = (
  number: number,
  at: string,
  fileIds: string[],
  decision?: Revision['decision']
): Revision => ({
  number,
  submittedAt: at,
  submittedBy: MANAGER.name,
  fileIds,
  decision,
})

const nwcJobs = buildJobs(NWC, [
  {
    n: 1,
    title: 'Spring menu launch — 30s hero spot',
    description:
      'Hero spot for the spring seasonal menu. Deliver 16:9 master plus captions. Open on the window shot, feature Lavender Oat Latte and Honey Cold Brew, end card with launch date.',
    status: 'for_review',
    priority: 'high',
    due: '2026-12-23',
    revision: 2,
    assetIds: ['a_nwc_1_script', 'a_nwc_1_raw', 'a_nwc_1_drive', 'a_nwc_1_feedback', 'm_nwc_intro', 'm_nwc_music', 'm_nwc_guide'],
    revisions: [
      rev(1, '2026-12-05T18:00:00Z', ['del_nwc_1_r1_21'], { type: 'changes_requested', by: 'Priya Shah', at: '2026-12-08T17:00:00Z', note: 'Open on the window shot and swap to the alt music track. See notes doc.' }),
      rev(2, '2026-12-15T18:00:00Z', ['del_nwc_1_r2_21', 'del_nwc_1_r2_30']),
    ],
  },
  {
    n: 2,
    title: 'Barista portrait series — 3×15s socials',
    description: 'Three 15-second portraits of our head baristas. Vertical and square crops. Natural sound only, no VO.',
    status: 'editing',
    priority: 'medium',
    due: '2026-12-30',
    revision: 1,
    assetIds: ['a_nwc_2_portrait', 'm_nwc_store', 'm_nwc_guide'],
    revisions: [
      rev(1, '2026-12-09T12:00:00Z', ['del_nwc_2_r1_30'], { type: 'changes_requested', by: 'Priya Shah', at: '2026-12-11T09:30:00Z', note: 'Shorten the intro on portrait 2 and add name supers.' }),
    ],
  },
  {
    n: 3,
    title: 'Cold brew bottling — behind the scenes',
    description: '60s BTS piece from the bottling line for the website and YouTube.',
    status: 'approved',
    priority: 'medium',
    due: '2026-12-08',
    revision: 2,
    assetIds: ['a_nwc_3_bts', 'm_nwc_intro'],
    revisions: [
      rev(1, '2026-11-30T12:00:00Z', ['del_nwc_3_r1_27'], { type: 'changes_requested', by: 'Priya Shah', at: '2026-12-01T10:00:00Z', note: 'Color is too cool. Warm up the highlights.' }),
      rev(2, '2026-12-06T12:00:00Z', ['del_nwc_3_r2_33', 'del_nwc_3_r2_26'], { type: 'approved', by: 'Priya Shah', at: '2026-12-07T09:00:00Z' }),
    ],
  },
  {
    n: 4,
    title: 'Holiday gift card promo — 15s',
    description: 'Quick promo for gift cards across in-store screens and paid social.',
    status: 'for_review',
    priority: 'urgent',
    due: '2026-12-22',
    revision: 3,
    assetIds: ['a_nwc_4_ref', 'm_nwc_logo', 'm_nwc_music'],
    revisions: [
      rev(1, '2026-12-03T12:00:00Z', ['del_nwc_4_r1_25'], { type: 'changes_requested', by: 'Priya Shah', at: '2026-12-04T11:00:00Z', note: 'Gift card needs to be on screen sooner.' }),
      rev(2, '2026-12-10T12:00:00Z', ['del_nwc_4_r2_25'], { type: 'changes_requested', by: 'Priya Shah', at: '2026-12-12T11:00:00Z', note: 'Use the red card design, not the green one.' }),
      rev(3, '2026-12-17T12:00:00Z', ['del_nwc_4_r3_25']),
    ],
  },
  {
    n: 5,
    title: 'Store opening recap — Capitol Hill',
    description: 'Recap of the opening weekend. 90s for YouTube, 30s cutdown for socials.',
    status: 'todo',
    priority: 'medium',
    due: '2027-01-09',
    revision: 0,
    assetIds: ['m_nwc_store', 'm_nwc_intro'],
  },
  {
    n: 6,
    title: 'Instagram reels cutdowns (9:16)',
    description: 'Cut three reels from the hero spot footage. Burned-in captions.',
    status: 'changes_requested',
    priority: 'low',
    due: '2027-01-05',
    revision: 1,
    revisions: [
      rev(1, '2026-12-11T12:00:00Z', ['del_nwc_6_r1_23'], { type: 'changes_requested', by: 'Priya Shah', at: '2026-12-14T16:00:00Z', note: 'Captions are too small on mobile. Bump to 72px.' }),
    ],
  },
  {
    n: 7,
    title: 'Founder interview — long form',
    description: 'We have 2 hours of interview footage with our founder. Looking for a 4–5 minute story edit for the website About page.',
    status: 'requested',
    priority: 'medium',
    due: '2027-01-20',
    revision: 0,
    createdBy: 'Priya Shah',
    createdByRole: 'client',
    createdAt: '2026-12-19T14:20:00Z',
  },
  {
    n: 8,
    title: 'Loyalty app tutorial',
    description: 'Screen-recorded walkthrough of the new loyalty app with branded overlays.',
    status: 'for_review',
    priority: 'high',
    due: '2026-12-28',
    revision: 1,
    assetIds: ['m_nwc_lowerthirds'],
    override: { type: 'unlimited', reason: 'Contract addendum: unlimited revisions until app launch.' },
    revisions: [rev(1, '2026-12-18T12:00:00Z', ['del_nwc_8_r1_29'])],
  },
  {
    n: 9,
    title: 'Latte art slow-mo b-roll',
    description: '120fps b-roll package for the social team.',
    status: 'approved',
    priority: 'low',
    due: '2026-11-30',
    revision: 1,
    revisions: [
      rev(1, '2026-11-28T12:00:00Z', ['del_nwc_9_r1_27'], { type: 'approved', by: 'Priya Shah', at: '2026-11-29T09:00:00Z' }),
    ],
  },
])

/* ---------------- Halcyon Fitness ---------------- */
const HAL = { id: 'ws_hal', key: 'HAL' }

const halAssets: Asset[] = [
  asset({ id: 'm_hal_studio', workspaceId: HAL.id, scope: 'master', category: 'Photography', name: 'halcyon-studio-wide.png', kind: 'photo', url: '/media/fitness-studio.png', sizeBytes: 2_800_000 }),
  asset({ id: 'm_hal_intro', workspaceId: HAL.id, scope: 'master', category: 'Intros', name: 'halcyon-logo-reveal.mp4', kind: 'video', url: VIDEOS.joyrides, poster: '/media/runner.png', sizeBytes: 38_000_000, durationSec: 15 }),
  asset({ id: 'a_hal_1_run', workspaceId: HAL.id, scope: 'job', name: 'bridge-run-sunrise.png', kind: 'photo', url: '/media/runner.png', sizeBytes: 2_200_000 }),
  deliverable(HAL.id, 'HAL', 1, 1, 'HAL-anthem-60s_rev1.mp4', VIDEOS.meltdowns, '/media/runner.png', '2026-12-16T12:00:00Z'),
  deliverable(HAL.id, 'HAL', 2, 1, 'HAL-hiit-teaser_rev1.mp4', VIDEOS.fun, '/media/fitness-studio.png', '2026-12-01T12:00:00Z'),
  deliverable(HAL.id, 'HAL', 2, 2, 'HAL-hiit-teaser_rev2.mp4', VIDEOS.joyrides, '/media/fitness-studio.png', '2026-12-07T12:00:00Z'),
  deliverable(HAL.id, 'HAL', 5, 1, 'HAL-testimonials_rev1.mp4', VIDEOS.escapes, '/media/fitness-studio.png', '2026-12-04T12:00:00Z'),
  deliverable(HAL.id, 'HAL', 5, 2, 'HAL-testimonials_rev2.mp4', VIDEOS.blazes, '/media/fitness-studio.png', '2026-12-14T12:00:00Z'),
]

const halJobs = buildJobs(HAL, [
  {
    n: 1,
    title: 'New year campaign — 60s anthem',
    description: 'Anthem film for January. Energetic edit, licensed track, supers from the copy deck.',
    status: 'for_review',
    priority: 'urgent',
    due: '2026-12-29',
    revision: 1,
    assetIds: ['a_hal_1_run', 'm_hal_intro'],
    revisions: [rev(1, '2026-12-16T12:00:00Z', ['del_hal_1_r1_24'])],
  },
  {
    n: 2,
    title: 'Class teaser: HIIT',
    description: '15s teaser for the HIIT class schedule.',
    status: 'approved',
    priority: 'medium',
    due: '2026-12-08',
    revision: 2,
    assetIds: ['m_hal_studio'],
    revisions: [
      rev(1, '2026-12-01T12:00:00Z', ['del_hal_2_r1_23'], { type: 'changes_requested', by: 'Dana Ortiz', at: '2026-12-02T12:00:00Z', note: 'Faster cuts in the first 5 seconds.' }),
      rev(2, '2026-12-07T12:00:00Z', ['del_hal_2_r2_23'], { type: 'approved', by: 'Dana Ortiz', at: '2026-12-08T09:00:00Z' }),
    ],
  },
  {
    n: 3,
    title: 'Trainer spotlight: Maya',
    description: '45s profile of head trainer Maya Okafor.',
    status: 'editing',
    priority: 'medium',
    due: '2027-01-06',
    revision: 0,
  },
  {
    n: 4,
    title: 'App onboarding walkthrough',
    description: 'Short onboarding video for the Halcyon app.',
    status: 'todo',
    priority: 'low',
    due: '2027-01-15',
    revision: 0,
  },
  {
    n: 5,
    title: 'Member testimonial cuts',
    description: 'Three 30s testimonial cuts from member interviews.',
    status: 'for_review',
    priority: 'high',
    due: '2026-12-24',
    revision: 2,
    revisions: [
      rev(1, '2026-12-04T12:00:00Z', ['del_hal_5_r1_25'], { type: 'changes_requested', by: 'Dana Ortiz', at: '2026-12-06T12:00:00Z', note: 'Swap testimonial 3 for Kenji.' }),
      rev(2, '2026-12-14T12:00:00Z', ['del_hal_5_r2_25']),
    ],
    extraRequest: { by: 'Dana Ortiz', at: '2026-12-19T10:00:00Z', note: 'Legal asked us to remove one claim. Could we get one more pass?', status: 'pending' },
  },
])

/* ---------------- Orbit Labs ---------------- */
const ORB = { id: 'ws_orb', key: 'ORB' }

const orbAssets: Asset[] = [
  asset({ id: 'm_orb_device', workspaceId: ORB.id, scope: 'master', category: 'Product', name: 'orbit-hub-hero.png', kind: 'photo', url: '/media/orbit-device.png', sizeBytes: 2_600_000 }),
]

const orbJobs = buildJobs(ORB, [
  {
    n: 1,
    title: 'Product reveal teaser',
    description: '20s teaser revealing the Orbit Hub.',
    status: 'editing',
    priority: 'high',
    due: '2027-01-12',
    revision: 0,
    assetIds: ['m_orb_device'],
  },
  {
    n: 2,
    title: 'Feature explainer: Scenes',
    description: 'Explain how Scenes automate lights and music.',
    status: 'todo',
    priority: 'medium',
    due: '2027-01-26',
    revision: 0,
  },
])

export const INITIAL_WORKSPACES: Workspace[] = [
  {
    id: NWC.id,
    key: NWC.key,
    name: 'Northwind Coffee — Spring campaign',
    client: 'Northwind Coffee',
    description: 'Seasonal launch spots, socials and in-store screens.',
    defaultRevisionLimit: 3,
    sharing: {
      visibility: 'private',
      token: 'nwc8f2k1q9',
      revoked: false,
      invites: [
        { email: 'priya@northwind.co', name: 'Priya Shah', invitedAt: '2026-11-18T10:00:00Z' },
        { email: 'sam@northwind.co', name: 'Sam Rivera', invitedAt: '2026-11-18T10:00:00Z' },
      ],
    },
    nextJobNumber: 10,
    createdAt: '2026-11-18T09:00:00Z',
  },
  {
    id: HAL.id,
    key: HAL.key,
    name: 'Halcyon Fitness — New year',
    client: 'Halcyon Fitness',
    description: 'January campaign and evergreen class content.',
    defaultRevisionLimit: 2,
    sharing: { visibility: 'public', token: 'hal3m7x0pz', revoked: false, invites: [] },
    nextJobNumber: 6,
    createdAt: '2026-11-25T09:00:00Z',
  },
  {
    id: ORB.id,
    key: ORB.key,
    name: 'Orbit Labs — Hub launch',
    client: 'Orbit Labs',
    description: 'Launch videos for the Orbit Hub.',
    defaultRevisionLimit: 3,
    sharing: {
      visibility: 'private',
      token: 'orb5t1w8nd',
      revoked: false,
      invites: [{ email: 'jordan@orbitlabs.io', name: 'Jordan Lee', invitedAt: '2026-12-10T10:00:00Z' }],
    },
    nextJobNumber: 3,
    createdAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'ws_atl',
    key: 'ATL',
    name: 'Atlas Realty — Listings',
    client: 'Atlas Realty',
    description: 'Property walkthroughs. Kickoff pending.',
    defaultRevisionLimit: 2,
    sharing: { visibility: 'private', token: 'atl9q2v4rc', revoked: false, invites: [] },
    nextJobNumber: 1,
    createdAt: '2026-12-20T09:00:00Z',
  },
]

export const INITIAL_ASSETS: Asset[] = [...nwcAssets, ...halAssets, ...orbAssets]

export const INITIAL_JOBS: Job[] = [...nwcJobs, ...halJobs, ...orbJobs].map((job) => ({
  ...job,
  revisions: job.revisions.map((r) => ({
    ...r,
    fileIds: INITIAL_ASSETS.filter(
      (a) => a.scope === 'deliverable' && a.jobId === job.id && a.revision === r.number
    ).map((a) => a.id),
  })),
}))
