// Bio puzzles: signaling pathways to rebuild by dragging genes into place, and a daily quiz.
// Coordinates are in a 600-wide box; h is the box height. Nodes marked given are shown filled in.
// Edge type "act" draws an arrow, "inh" a flat bar. A node or edge end can also be a group id.
import { rng } from "./lilypad.js";

export const PATHWAYS = [
  {
    id: "egfr", name: "EGFR signaling", h: 470, membrane: 95, nucleus: 420,
    blurb: "A growth factor turns on a receptor tyrosine kinase, which drives two arms: RAS–MAPK for proliferation and PI3K–AKT–mTOR for survival and growth.",
    nodes: [
      { id: "egf", label: "EGF", x: 300, y: 35, given: true },
      { id: "egfr", label: "EGFR", x: 300, y: 95, fact: "Receptor tyrosine kinase: ligand binding causes dimerization and autophosphorylation of its C-terminal tyrosines. Activating mutations (exon 19 deletions, L858R) in lung adenocarcinoma respond to erlotinib or osimertinib; osimertinib also covers the T790M resistance mutation. Cetuximab, an antibody, is used in RAS-wild-type colorectal cancer." },
      { id: "grb2", label: "GRB2", x: 170, y: 155, fact: "Adaptor: its SH2 domain binds phosphotyrosines on the receptor and its SH3 domains hold SOS, bringing SOS to the membrane where RAS is." },
      { id: "sos", label: "SOS", x: 170, y: 210, fact: "A guanine nucleotide exchange factor (GEF): it makes RAS release GDP so it can load GTP and switch on." },
      { id: "ras", label: "RAS", x: 170, y: 265, fact: "Small GTPase, active when GTP-bound. KRAS G12 mutations block GTP hydrolysis and keep it on; KRAS G12C is targeted by sotorasib and adagrasib. NF1, a GTPase-activating protein (GAP), turns RAS off." },
      { id: "raf", label: "RAF", x: 170, y: 320, fact: "Serine/threonine kinase recruited by active RAS. BRAF V600E (about half of melanomas) is treated with vemurafenib or dabrafenib, usually combined with a MEK inhibitor." },
      { id: "mek", label: "MEK", x: 170, y: 375, fact: "MEK1/2 are dual-specificity kinases whose only well-known substrates are ERK1/2. Trametinib and cobimetinib are MEK inhibitors." },
      { id: "erk", label: "ERK", x: 300, y: 375, fact: "ERK1/2 phosphorylate many targets and move into the nucleus to switch on immediate-early genes such as FOS (via ELK1), driving proliferation." },
      { id: "genes", label: "Proliferation genes", x: 300, y: 445, given: true },
      { id: "pi3k", label: "PI3K", x: 400, y: 155, fact: "Lipid kinase that turns PIP2 into PIP3. Hotspot mutations in PIK3CA (the p110α subunit, e.g. H1047R) are common in breast cancer and targeted by alpelisib." },
      { id: "pip3", label: "PIP3", x: 400, y: 210, fact: "A membrane lipid second messenger that recruits PH-domain proteins like PDK1 and AKT." },
      { id: "pten", label: "PTEN", x: 535, y: 210, fact: "Lipid phosphatase that converts PIP3 back to PIP2, opposing PI3K. A tumor suppressor lost in glioblastoma, prostate and endometrial cancer; germline loss causes PTEN hamartoma (Cowden) syndrome." },
      { id: "akt", label: "AKT", x: 400, y: 265, fact: "Survival kinase, activated by PDK1 (T308) and mTORC2 (S473). It inhibits BAD, FOXO transcription factors and TSC2." },
      { id: "mtor", label: "mTORC1", x: 400, y: 320, fact: "Master growth regulator: phosphorylates S6K and 4E-BP1 to boost protein synthesis. Inhibited by rapamycin and its analogs (everolimus, temsirolimus) via FKBP12." },
    ],
    edges: [["egf", "egfr"], ["egfr", "grb2"], ["grb2", "sos"], ["sos", "ras"], ["ras", "raf"], ["raf", "mek"], ["mek", "erk"], ["erk", "genes"],
      ["egfr", "pi3k"], ["pi3k", "pip3"], ["pten", "pip3", "inh"], ["pip3", "akt"], ["akt", "mtor"]],
    distractors: ["JAK2", "SMAD4", "β-catenin"],
  },
  {
    id: "p53", name: "p53 and DNA damage", h: 440,
    blurb: "DNA damage sensors activate checkpoint kinases, which stabilize p53. p53 then either pauses the cell cycle to allow repair or triggers apoptosis.",
    nodes: [
      { id: "dmg", label: "DNA damage", x: 300, y: 35, given: true },
      { id: "atm", label: "ATM", x: 190, y: 100, fact: "Kinase activated by double-strand breaks (recruited by the MRN complex). Loss causes ataxia-telangiectasia: neurodegeneration, immunodeficiency and cancer risk." },
      { id: "atr", label: "ATR", x: 410, y: 100, fact: "Kinase activated by RPA-coated single-stranded DNA at stalled replication forks, together with ATRIP. ATR inhibitors (e.g. ceralasertib) are in clinical trials." },
      { id: "chk2", label: "CHK2", x: 190, y: 160, fact: "Checkpoint kinase downstream of ATM; phosphorylates p53 and CDC25A. Germline CHEK2 variants moderately raise breast cancer risk." },
      { id: "chk1", label: "CHK1", x: 410, y: 160, fact: "Checkpoint kinase downstream of ATR; it inactivates CDC25 phosphatases so CDKs stay off, holding cells at S and G2/M." },
      { id: "p53", label: "p53", x: 300, y: 225, fact: "Transcription factor called the guardian of the genome. TP53 is mutated in about half of human cancers; germline mutations cause Li-Fraumeni syndrome." },
      { id: "mdm2", label: "MDM2", x: 470, y: 225, fact: "E3 ubiquitin ligase that sends p53 to the proteasome. MDM2 is itself a p53 target gene, forming a negative feedback loop. Amplified in some sarcomas; nutlins block the MDM2–p53 interaction." },
      { id: "p21", label: "p21", x: 170, y: 295, fact: "CDKN1A, a CDK inhibitor and a key p53 target that halts the cell in G1." },
      { id: "cdk2", label: "CDK2", x: 170, y: 355, fact: "With cyclin E it phosphorylates RB to push cells from G1 into S phase. p21 blocks it." },
      { id: "s", label: "S-phase entry", x: 170, y: 415, given: true },
      { id: "bax", label: "BAX", x: 430, y: 325, fact: "Pro-apoptotic BCL-2 family effector and p53 target: it oligomerizes in the mitochondrial outer membrane and releases cytochrome c." },
      { id: "apo", label: "Apoptosis", x: 430, y: 405, given: true },
    ],
    edges: [["dmg", "atm"], ["dmg", "atr"], ["atm", "chk2"], ["atr", "chk1"], ["chk2", "p53"], ["chk1", "p53"], ["mdm2", "p53", "inh"],
      ["p53", "p21"], ["p21", "cdk2", "inh"], ["cdk2", "s"], ["p53", "bax"], ["bax", "apo"]],
    distractors: ["GLI1", "STAT3", "NOTCH1"],
  },
  {
    id: "wnt", name: "Wnt / β-catenin", h: 460, membrane: 100, nucleus: 340,
    blurb: "With Wnt bound, the destruction complex is switched off, so β-catenin builds up, enters the nucleus and turns on TCF/LEF target genes.",
    nodes: [
      { id: "wnt", label: "WNT", x: 300, y: 35, given: true },
      { id: "fzd", label: "Frizzled", x: 230, y: 100, fact: "Seven-pass transmembrane Wnt receptor." },
      { id: "lrp", label: "LRP5/6", x: 370, y: 100, fact: "Co-receptor whose phosphorylated tail captures Axin. LRP5 mutations change bone density (gain raises it, loss causes osteoporosis-pseudoglioma)." },
      { id: "dvl", label: "Dishevelled", x: 300, y: 165, fact: "Scaffold that, once Wnt binds, helps take apart the destruction complex." },
      { id: "apc", label: "APC", x: 170, y: 235, fact: "Scaffold in the destruction complex. Truncated in about 80% of colorectal cancers; germline loss causes familial adenomatous polyposis (FAP)." },
      { id: "axin", label: "Axin", x: 300, y: 235, fact: "The concentration-limiting scaffold of the destruction complex. Tankyrase inhibitors stabilize Axin and lower Wnt signaling." },
      { id: "gsk", label: "GSK3β", x: 430, y: 235, fact: "Kinase that phosphorylates β-catenin (after priming by CK1), marking it for β-TrCP ubiquitination and degradation." },
      { id: "bcat", label: "β-catenin", x: 300, y: 310, fact: "Transcriptional coactivator, also bound to E-cadherin at adherens junctions. Stabilizing exon 3 CTNNB1 mutations occur in liver cancers and desmoid tumors." },
      { id: "tcf", label: "TCF/LEF", x: 300, y: 375, fact: "DNA-binding factors that repress targets alone and activate them when β-catenin binds." },
      { id: "myc", label: "MYC", x: 210, y: 435, fact: "Growth-driving transcription factor; a key Wnt target in colon crypts." },
      { id: "ccnd1", label: "Cyclin D1", x: 390, y: 435, fact: "CCND1 drives G1 progression with CDK4/6, linking Wnt to proliferation." },
    ],
    groups: [{ id: "dc", label: "destruction complex", nodes: ["apc", "axin", "gsk"] }],
    edges: [["wnt", "fzd"], ["wnt", "lrp"], ["fzd", "dvl"], ["lrp", "dvl"], ["dvl", "dc", "inh"], ["dc", "bcat", "inh"], ["bcat", "tcf"], ["tcf", "myc"], ["tcf", "ccnd1"]],
    distractors: ["SMO", "RB1", "IKKβ"],
  },
  {
    id: "apoptosis", name: "Intrinsic apoptosis", h: 460,
    blurb: "Stress tips the BCL-2 family balance toward BAX/BAK, mitochondria release cytochrome c, and a caspase cascade dismantles the cell.",
    nodes: [
      { id: "stress", label: "Cell stress", x: 300, y: 35, given: true },
      { id: "bim", label: "BIM", x: 300, y: 100, fact: "BH3-only sensor protein: it neutralizes all the pro-survival BCL-2 proteins and can directly activate BAX/BAK." },
      { id: "bcl2", label: "BCL-2", x: 150, y: 165, fact: "Anti-apoptotic protein. Overexpressed through t(14;18) in follicular lymphoma. Venetoclax, a BH3 mimetic, is used in CLL and AML." },
      { id: "bax", label: "BAX/BAK", x: 300, y: 165, fact: "Effector proteins that form pores in the mitochondrial outer membrane (MOMP), the point of no return." },
      { id: "cytc", label: "Cytochrome c", x: 300, y: 235, fact: "Normally carries electrons in the respiratory chain; once released into the cytosol it binds APAF1." },
      { id: "apaf1", label: "APAF1", x: 180, y: 305, fact: "Assembles with cytochrome c and dATP into the apoptosome, a wheel-shaped platform." },
      { id: "casp9", label: "Caspase-9", x: 420, y: 305, fact: "Initiator caspase activated on the apoptosome." },
      { id: "casp3", label: "Caspase-3", x: 300, y: 380, fact: "Executioner caspase: cleaves hundreds of proteins including PARP and ICAD (freeing the DNase that fragments DNA)." },
      { id: "xiap", label: "XIAP", x: 470, y: 380, fact: "Inhibitor of apoptosis protein that blocks caspases-3, -7 and -9. Released SMAC/DIABLO antagonizes it; SMAC mimetics are in trials." },
      { id: "death", label: "Cell death", x: 300, y: 440, given: true },
    ],
    edges: [["stress", "bim"], ["bim", "bcl2", "inh"], ["bim", "bax"], ["bcl2", "bax", "inh"], ["bax", "cytc"], ["cytc", "apaf1"], ["apaf1", "casp9"], ["casp9", "casp3"], ["xiap", "casp3", "inh"], ["casp3", "death"]],
    distractors: ["CDK4", "SOS", "STAT5"],
  },
  {
    id: "jakstat", name: "JAK–STAT", h: 400, membrane: 95, nucleus: 300,
    blurb: "Cytokine receptors have no kinase of their own: associated JAKs phosphorylate STATs, which dimerize, enter the nucleus and are shut off by feedback.",
    nodes: [
      { id: "il6", label: "Cytokine (IL-6)", x: 300, y: 35, given: true },
      { id: "rec", label: "Receptor", x: 300, y: 95, given: true },
      { id: "jak", label: "JAK", x: 180, y: 160, fact: "Receptor-associated tyrosine kinase. JAK2 V617F drives polycythemia vera and other myeloproliferative neoplasms (ruxolitinib); JAK inhibitors like tofacitinib treat rheumatoid arthritis." },
      { id: "stat", label: "STAT", x: 300, y: 230, fact: "Phosphorylated on a tyrosine, it dimerizes through SH2–phosphotyrosine binding and enters the nucleus. STAT3 loss-of-function causes hyper-IgE (Job) syndrome." },
      { id: "socs", label: "SOCS", x: 420, y: 160, fact: "Suppressor of cytokine signaling: a STAT target gene that turns off JAK and the receptor, a classic negative feedback loop." },
      { id: "pias", label: "PIAS", x: 470, y: 230, fact: "Protein inhibitor of activated STAT: blocks STAT DNA binding, partly through SUMOylation." },
      { id: "genes", label: "Target genes", x: 300, y: 350, given: true },
    ],
    edges: [["il6", "rec"], ["rec", "jak"], ["jak", "stat"], ["stat", "genes"], ["genes", "socs"], ["socs", "jak", "inh"], ["pias", "stat", "inh"]],
    distractors: ["BRAF", "Caspase-8", "PTCH1", "SMAD2/3"],
  },
  {
    id: "hedgehog", name: "Hedgehog", h: 400, membrane: 95, nucleus: 300,
    blurb: "Hedgehog binding relieves PTCH1's brake on SMO; SMO then frees GLI transcription factors from SUFU. Much of this happens in the primary cilium.",
    nodes: [
      { id: "shh", label: "SHH", x: 300, y: 35, given: true },
      { id: "ptch", label: "PTCH1", x: 220, y: 95, fact: "Receptor that keeps SMO off when no ligand is around. Germline loss causes Gorlin syndrome (many basal cell carcinomas, medulloblastoma)." },
      { id: "smo", label: "SMO", x: 380, y: 95, fact: "Seven-pass protein that moves into the primary cilium when active. Vismodegib and sonidegib inhibit it in basal cell carcinoma." },
      { id: "sufu", label: "SUFU", x: 300, y: 175, fact: "Holds GLI proteins in the cytoplasm and promotes their processing to repressors. Germline mutations predispose to medulloblastoma." },
      { id: "gli", label: "GLI", x: 300, y: 245, fact: "Zinc-finger transcription factors (GLI1–3); GLI2 mostly activates and GLI3 mostly represses. Arsenic trioxide can inhibit GLI." },
      { id: "genes", label: "Targets (PTCH1, GLI1)", x: 300, y: 350, given: true },
    ],
    edges: [["shh", "ptch", "inh"], ["ptch", "smo", "inh"], ["smo", "sufu", "inh"], ["sufu", "gli", "inh"], ["gli", "genes"]],
    distractors: ["Frizzled", "NICD", "TRADD", "MDM2"],
  },
  {
    id: "notch", name: "Notch", h: 430, membrane: 100, nucleus: 300,
    blurb: "Notch is a receptor that becomes a transcription factor: ligand on a neighboring cell triggers two cuts that free its intracellular domain.",
    nodes: [
      { id: "lig", label: "DLL / Jagged", x: 300, y: 35, given: true },
      { id: "notch", label: "NOTCH", x: 300, y: 100, fact: "Single-pass receptor. Activating NOTCH1 mutations are common in T-cell ALL; NOTCH3 mutations cause CADASIL, a hereditary stroke disorder." },
      { id: "adam", label: "ADAM10", x: 170, y: 165, fact: "Metalloprotease that makes the S2 cut once the ligand mechanically pulls on Notch." },
      { id: "gsec", label: "γ-secretase", x: 430, y: 165, fact: "Intramembrane protease (catalytic subunit presenilin) that makes the S3 cut. It also cleaves APP in Alzheimer's disease. The γ-secretase inhibitor nirogacestat is approved for desmoid tumors." },
      { id: "nicd", label: "NICD", x: 300, y: 235, fact: "Notch intracellular domain: released into the cytoplasm, it travels to the nucleus." },
      { id: "rbpj", label: "RBPJ (CSL)", x: 200, y: 320, fact: "DNA-binding factor that represses targets alone and activates them once NICD binds." },
      { id: "maml", label: "MAML", x: 400, y: 320, fact: "Mastermind-like coactivator that completes the NICD–RBPJ transcription complex." },
      { id: "hes", label: "HES1", x: 300, y: 395, fact: "bHLH transcriptional repressor; a canonical Notch target used in lateral inhibition between neighboring cells." },
    ],
    edges: [["lig", "notch"], ["notch", "adam"], ["adam", "gsec"], ["gsec", "nicd"], ["nicd", "rbpj"], ["nicd", "maml"], ["rbpj", "hes"], ["maml", "hes"]],
    distractors: ["SMO", "IκBα", "GRB2"],
  },
  {
    id: "tgfb", name: "TGF-β / SMAD", h: 400, membrane: 95, nucleus: 300,
    blurb: "TGF-β brings two serine/threonine kinase receptors together; the type I receptor phosphorylates SMAD2/3, which partner with SMAD4 in the nucleus.",
    nodes: [
      { id: "tgfb", label: "TGF-β", x: 300, y: 35, given: true },
      { id: "r2", label: "TβRII", x: 220, y: 95, fact: "Constitutively active serine/threonine kinase receptor that phosphorylates TβRI once ligand binds. TGFBR2 frameshift mutations are frequent in microsatellite-unstable colorectal cancer." },
      { id: "r1", label: "TβRI (ALK5)", x: 380, y: 95, fact: "Type I receptor kinase that phosphorylates the receptor-regulated SMADs." },
      { id: "smad7", label: "SMAD7", x: 520, y: 165, fact: "Inhibitory SMAD induced by the pathway: it blocks TβRI, a negative feedback loop." },
      { id: "smad23", label: "SMAD2/3", x: 380, y: 180, fact: "Receptor-regulated SMADs: phosphorylated at their C-terminus, they bind SMAD4." },
      { id: "smad4", label: "SMAD4", x: 220, y: 230, fact: "The common partner SMAD. Lost in about half of pancreatic cancers (once called DPC4); germline mutations cause juvenile polyposis." },
      { id: "genes", label: "Targets (p15, p21, SNAIL)", x: 300, y: 350, given: true },
    ],
    edges: [["tgfb", "r2"], ["r2", "r1"], ["r1", "smad23"], ["smad7", "r1", "inh"], ["smad23", "smad4"], ["smad4", "genes"]],
    distractors: ["STAT1", "SUFU", "RAF"],
  },
  {
    id: "g1s", name: "G1/S checkpoint", h: 420,
    blurb: "Mitogens make cyclin D; cyclin D–CDK4/6 and then cyclin E–CDK2 phosphorylate RB, freeing E2F to switch on S-phase genes.",
    nodes: [
      { id: "mito", label: "Mitogens", x: 300, y: 35, given: true },
      { id: "ccnd", label: "Cyclin D", x: 200, y: 100, fact: "Induced by mitogen signaling (e.g. through ERK). CCND1 is amplified in breast cancer and translocated by t(11;14) in mantle cell lymphoma." },
      { id: "p16", label: "p16", x: 470, y: 100, fact: "INK4 family CDK inhibitor encoded by CDKN2A, deleted in many cancers; germline mutations cause familial melanoma." },
      { id: "cdk46", label: "CDK4/6", x: 340, y: 170, fact: "With cyclin D, starts RB phosphorylation. Palbociclib, ribociclib and abemaciclib plus endocrine therapy are standard in HR+ breast cancer." },
      { id: "rb", label: "RB", x: 300, y: 260, fact: "Pocket protein that binds and silences E2F when underphosphorylated. RB1 loss causes retinoblastoma (Knudson's two hits); HPV E7 binds and inactivates RB." },
      { id: "e2f", label: "E2F", x: 300, y: 330, fact: "Transcription factors for S-phase genes such as cyclin E, cyclin A and DNA polymerase subunits." },
      { id: "cdk2", label: "CDK2", x: 480, y: 260, fact: "With cyclin E (an E2F target), finishes RB phosphorylation, a positive feedback loop that makes the G1/S switch irreversible." },
      { id: "s", label: "S-phase genes", x: 300, y: 395, given: true },
    ],
    edges: [["mito", "ccnd"], ["ccnd", "cdk46"], ["p16", "cdk46", "inh"], ["cdk46", "rb", "inh"], ["cdk2", "rb", "inh"], ["rb", "e2f", "inh"], ["e2f", "cdk2"], ["e2f", "s"]],
    distractors: ["BAX", "SMO", "JAK1"],
  },
  {
    id: "nfkb", name: "NF-κB (TNF)", h: 460, membrane: 95, nucleus: 380,
    blurb: "TNF signaling assembles a receptor complex that activates IKK; IKK marks IκBα for destruction, freeing NF-κB to enter the nucleus.",
    nodes: [
      { id: "tnf", label: "TNF-α", x: 300, y: 35, given: true },
      { id: "tnfr", label: "TNFR1", x: 300, y: 95, fact: "Death-domain receptor; anti-TNF drugs (infliximab, adalimumab, etanercept) block this axis in rheumatoid arthritis and IBD." },
      { id: "tradd", label: "TRADD", x: 190, y: 160, fact: "Death-domain adaptor that binds the activated receptor and recruits TRAF2 and RIPK1." },
      { id: "traf2", label: "TRAF2", x: 410, y: 160, fact: "E3 ligase in the receptor complex that builds K63-linked ubiquitin chains as a signaling platform." },
      { id: "ikk", label: "IKK complex", x: 300, y: 225, fact: "IKKα, IKKβ and the scaffold NEMO. NEMO mutations cause incontinentia pigmenti and immunodeficiency." },
      { id: "ikb", label: "IκBα", x: 300, y: 295, fact: "Holds NF-κB in the cytoplasm by masking its nuclear localization signal. Once phosphorylated by IKK it is ubiquitinated and degraded by the proteasome; bortezomib blocks this step." },
      { id: "nfkb", label: "NF-κB (p65/p50)", x: 300, y: 360, fact: "Transcription factor for inflammatory and survival genes. One of its targets is IκBα itself, a negative feedback loop." },
      { id: "genes", label: "Inflammation genes", x: 300, y: 430, given: true },
    ],
    edges: [["tnf", "tnfr"], ["tnfr", "tradd"], ["tradd", "traf2"], ["traf2", "ikk"], ["ikk", "ikb", "inh"], ["ikb", "nfkb", "inh"], ["nfkb", "genes"]],
    distractors: ["APC", "PTEN", "CHK1"],
  },
];

/** Today's pathway, one after another through the list. */
export const dayNumber = (iso) => Math.floor(Date.parse(`${iso}T12:00:00Z`) / 86400000);
export const pathwayFor = (iso) => PATHWAYS[dayNumber(iso) % PATHWAYS.length];

/** The genes to drag, shuffled the same way each time for a given seed. */
export function bankFor(p, seed) {
  const chips = [...p.nodes.filter((n) => !n.given).map((n) => n.label), ...(p.distractors || [])];
  const r = rng(`${seed}:${p.id}`);
  for (let i = chips.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [chips[i], chips[j]] = [chips[j], chips[i]]; }
  return chips;
}

/* ------------------------------------------------------------------ Quiz */
// a = index of the right answer. Topics: molecular, methods, genetics, immunology, cancer, pharmacology, clinical research.
export const QUESTIONS = [
  { id: "q1", t: "Methods", q: "SpCas9 needs which PAM directly 3′ of its target sequence?", o: ["NGG", "TTTV", "NNGRRT", "NAAAAC"], a: 0, e: "SpCas9 recognizes 5′-NGG-3′ and cuts about 3 bp upstream of it. TTTV is the PAM for Cas12a; NNGRRT is for SaCas9." },
  { id: "q2", t: "Methods", q: "After a Cas9 double-strand break with no repair template, which pathway usually fixes it and leaves small insertions or deletions?", o: ["Homology-directed repair", "Non-homologous end joining", "Mismatch repair", "Base excision repair"], a: 1, e: "NHEJ is fast, active throughout the cell cycle, and error-prone, so it is how most CRISPR knockouts are made. HDR needs a template and is mostly limited to S/G2." },
  { id: "q3", t: "Methods", q: "In qPCR at 100% efficiency, sample A has a Ct 3 cycles lower than sample B. Roughly how much more starting template does A have?", o: ["3-fold", "6-fold", "8-fold", "30-fold"], a: 2, e: "Each cycle doubles the product, so 3 cycles earlier means 2³ = 8 times more template." },
  { id: "q4", t: "Methods", q: "In SDS-PAGE, what does SDS do?", o: ["Reduces disulfide bonds", "Denatures proteins and coats them with negative charge roughly proportional to length", "Stains proteins so they can be seen", "Separates proteins by isoelectric point"], a: 1, e: "SDS unfolds proteins and gives them a uniform charge-to-mass ratio, so they migrate by size. Disulfides are reduced by DTT or β-mercaptoethanol." },
  { id: "q5", t: "Methods", q: "In flow cytometry, side scatter (SSC) mainly reflects a cell's…", o: ["Size", "Granularity or internal complexity", "DNA content", "Viability"], a: 1, e: "Forward scatter roughly tracks size; side scatter tracks granularity (e.g. granulocytes have high SSC)." },
  { id: "q6", t: "Methods", q: "ATAC-seq maps…", o: ["Protein–DNA binding sites using antibodies", "Open, accessible chromatin using a hyperactive Tn5 transposase", "DNA methylation using bisulfite", "3D chromatin contacts"], a: 1, e: "Tn5 inserts sequencing adapters preferentially into accessible chromatin. ChIP-seq uses antibodies, bisulfite sequencing reads methylation, and Hi-C maps 3D contacts." },
  { id: "q7", t: "Methods", q: "In single-cell RNA-seq, unique molecular identifiers (UMIs) are used to…", o: ["Tell which cell a read came from", "Collapse PCR duplicates so each original molecule is counted once", "Mark spike-in controls", "Identify the sequencing lane"], a: 1, e: "UMIs tag each captured molecule before amplification. The cell barcode, a separate sequence, tells which cell a read came from." },
  { id: "q8", t: "Methods", q: "TPM normalization in RNA-seq corrects for…", o: ["Batch effects only", "Gene length and sequencing depth", "GC content only", "Ribosomal RNA contamination"], a: 1, e: "Transcripts per million divides by gene length first, then scales each sample to one million, so values are comparable within and between samples." },
  { id: "q9", t: "Methods", q: "In a Cre-lox mouse, two loxP sites in the same orientation flanking an exon lead Cre to…", o: ["Invert the exon", "Excise the exon", "Duplicate the exon", "Methylate the exon"], a: 1, e: "Same-orientation loxP sites give excision; opposite orientation gives inversion. CreERT2 makes this tamoxifen-inducible." },
  { id: "q10", t: "Methods", q: "Which mice are most often used to grow patient-derived xenografts and human immune systems?", o: ["C57BL/6", "BALB/c", "NSG (NOD-scid IL2Rγ-null)", "129/Sv"], a: 2, e: "NSG mice lack T, B and NK cells, so human tissues engraft well." },
  { id: "q11", t: "Molecular", q: "Peptidyl transferase activity in the ribosome comes from…", o: ["A ribosomal protein in the small subunit", "rRNA in the large subunit", "Elongation factor EF-Tu", "The tRNA anticodon"], a: 1, e: "The ribosome is a ribozyme: 23S/28S rRNA in the large subunit catalyzes peptide bond formation." },
  { id: "q12", t: "Molecular", q: "Nonsense-mediated decay is usually triggered when a premature stop codon sits…", o: ["In the 5′ UTR", "More than about 50–55 nt upstream of the last exon–exon junction", "In the last exon", "Inside an intron"], a: 1, e: "Exon junction complexes left downstream of a stop codon flag the mRNA for decay. Stops in the last exon usually escape NMD." },
  { id: "q13", t: "Molecular", q: "MicroRNAs most often repress targets by base-pairing their seed (nt 2–8) with…", o: ["The 5′ cap", "The start codon", "The 3′ UTR", "Introns"], a: 2, e: "miRNA–RISC binds mostly 3′ UTR sites, reducing translation and promoting mRNA decay." },
  { id: "q14", t: "Molecular", q: "Telomerase is best described as…", o: ["A DNA polymerase that needs a primer", "A reverse transcriptase that carries its own RNA template", "A helicase", "A nuclease that trims chromosome ends"], a: 1, e: "TERT (protein) copies the TERC RNA template onto chromosome ends. TERT promoter mutations are common in melanoma and glioblastoma." },
  { id: "q15", t: "Molecular", q: "H3K27me3 is deposited by ___ and generally marks ___ chromatin.", o: ["PRC2 (EZH2); repressed", "MLL; active promoter", "p300; enhancer", "SETD2; transcribed gene body"], a: 0, e: "EZH2 in PRC2 trimethylates H3K27 to silence genes; tazemetostat inhibits EZH2. H3K4me3 marks active promoters; H3K36me3 marks gene bodies." },
  { id: "q16", t: "Molecular", q: "Methylation of a CpG island in a promoter usually…", o: ["Activates the gene", "Silences the gene", "Has no effect on expression", "Causes the gene to be spliced differently"], a: 1, e: "Promoter CpG island methylation recruits methyl-binding proteins and represses transcription, e.g. MLH1 silencing in sporadic MSI colorectal cancer." },
  { id: "q17", t: "Molecular", q: "In E. coli, the lac operon is expressed most strongly when…", o: ["Glucose is present and lactose is absent", "Both glucose and lactose are present", "Glucose is absent and lactose is present", "Both are absent"], a: 2, e: "Lactose (allolactose) removes the LacI repressor, and low glucose raises cAMP so CAP–cAMP boosts transcription." },
  { id: "q18", t: "Molecular", q: "Rapamycin inhibits mTORC1 by first binding…", o: ["Raptor", "FKBP12", "RHEB", "AMPK"], a: 1, e: "Rapamycin–FKBP12 binds the FRB domain of mTOR. mTORC2 is relatively insensitive to acute rapamycin." },
  { id: "q19", t: "Molecular", q: "The Warburg effect describes cancer cells that…", o: ["Rely only on fatty acid oxidation", "Use glycolysis and make lactate even when oxygen is available", "Cannot take up glucose", "Have no mitochondria"], a: 1, e: "Aerobic glycolysis supports biosynthesis. It is the basis of FDG-PET imaging, which sees high glucose uptake." },
  { id: "q20", t: "Molecular", q: "A competitive enzyme inhibitor…", o: ["Lowers Vmax, Km unchanged", "Raises apparent Km, Vmax unchanged", "Lowers both Km and Vmax", "Raises Vmax"], a: 1, e: "Enough substrate can outcompete it, so Vmax is reached but at higher substrate concentration (higher apparent Km)." },
  { id: "q21", t: "Genetics", q: "Knudson's two-hit hypothesis came from studying…", o: ["Colorectal cancer", "Retinoblastoma", "Breast cancer", "Chronic myeloid leukemia"], a: 1, e: "Hereditary retinoblastoma appeared earlier and in both eyes, explained by one inherited RB1 hit plus one somatic hit." },
  { id: "q22", t: "Genetics", q: "A recessive disease affects 1 in 10,000 people. About what fraction are carriers?", o: ["1 in 25", "1 in 50", "1 in 100", "1 in 5,000"], a: 1, e: "q² = 1/10,000 so q = 0.01 and 2pq ≈ 0.02, about 1 in 50 (Hardy–Weinberg)." },
  { id: "q23", t: "Genetics", q: "A man with an X-linked recessive disease and a non-carrier woman have a daughter. Chance she is a carrier?", o: ["0%", "25%", "50%", "100%"], a: 3, e: "Every daughter gets her father's only X. None of his sons are affected, because they get his Y." },
  { id: "q24", t: "Genetics", q: "Anticipation (earlier, more severe disease in later generations) is typical of…", o: ["Mitochondrial disease", "Trinucleotide repeat expansions like Huntington's", "Imprinting disorders", "X-linked dominant disease"], a: 1, e: "Unstable repeats (CAG in HTT, CGG in FMR1, CTG in DMPK) can expand when passed on." },
  { id: "q25", t: "Genetics", q: "Most GWAS hits for complex traits fall in…", o: ["Protein-coding exons", "Non-coding regions such as enhancers", "Mitochondrial DNA", "Centromeres"], a: 1, e: "Most associated variants are non-coding and often regulatory; the lead SNP may just be in linkage disequilibrium with the causal one." },
  { id: "q26", t: "Genetics", q: "Mendelian randomization uses genetic variants as…", o: ["Outcome measures", "Instrumental variables for an exposure", "Confounders to adjust for", "Controls for batch effects"], a: 1, e: "Because alleles are assigned at conception, variants that change an exposure (like LDL) can test causality with less confounding." },
  { id: "q27", t: "Genetics", q: "Lynch syndrome is caused by germline defects in…", o: ["Homologous recombination genes", "Mismatch repair genes (MLH1, MSH2, MSH6, PMS2)", "Nucleotide excision repair", "Telomere maintenance"], a: 1, e: "Loss of mismatch repair leads to microsatellite instability, colorectal and endometrial cancer, and strong responses to PD-1 blockade." },
  { id: "q28", t: "Cancer", q: "Which of these is a tumor suppressor rather than an oncogene?", o: ["KRAS", "MYC", "TP53", "ERBB2 (HER2)"], a: 2, e: "TP53 loss removes a brake; KRAS, MYC and HER2 drive cancer when activated or amplified." },
  { id: "q29", t: "Cancer", q: "PARP inhibitors like olaparib work best in tumors deficient in…", o: ["Mismatch repair", "Homologous recombination (e.g. BRCA1/2)", "Non-homologous end joining", "Base excision repair"], a: 1, e: "Synthetic lethality: PARP trapping creates lesions that need HR to repair. BRCA-mutant ovarian, breast, prostate and pancreatic cancers respond." },
  { id: "q30", t: "Cancer", q: "Imatinib was designed against which fusion kinase?", o: ["EML4-ALK", "BCR-ABL", "PML-RARA", "TMPRSS2-ERG"], a: 1, e: "BCR-ABL from t(9;22), the Philadelphia chromosome, drives CML. Imatinib also hits KIT, which is why it works in GIST." },
  { id: "q31", t: "Cancer", q: "Osimertinib was designed specifically to overcome which EGFR resistance mutation?", o: ["L858R", "T790M", "C797S", "Exon 20 insertion"], a: 1, e: "T790M, the gatekeeper mutation, causes resistance to first-generation EGFR inhibitors. C797S later blocks osimertinib's covalent binding." },
  { id: "q32", t: "Cancer", q: "Sotorasib covalently binds KRAS G12C in which state?", o: ["GTP-bound (active)", "GDP-bound (inactive)", "Bound to RAF", "Farnesylated only"], a: 1, e: "It traps KRAS G12C in the inactive GDP state through the switch-II pocket, so it depends on the mutant's leftover GTP hydrolysis." },
  { id: "q33", t: "Cancer", q: "Why can BRAF inhibitors cause skin squamous cell carcinomas?", o: ["They are mutagenic", "Paradoxical MAPK activation through RAF dimers in BRAF-wild-type cells", "They suppress T cells", "They block p53"], a: 1, e: "In cells with active RAS, the drug can transactivate the partner RAF in a dimer. Adding a MEK inhibitor reduces this." },
  { id: "q34", t: "Cancer", q: "Microsatellite-instability-high tumors respond well to checkpoint inhibitors mainly because…", o: ["They express more PD-L1", "Their many mutations create neoantigens", "They have no MHC", "They grow slowly"], a: 1, e: "High tumor mutational burden yields neoantigens T cells can see. Pembrolizumab has a tissue-agnostic approval for MSI-H/dMMR tumors." },
  { id: "q35", t: "Cancer", q: "Trastuzumab targets…", o: ["EGFR", "HER2", "VEGF-A", "CD20"], a: 1, e: "Trastuzumab binds HER2 (ERBB2), amplified in about 15–20% of breast cancers. Bevacizumab targets VEGF-A; rituximab targets CD20." },
  { id: "q36", t: "Cancer", q: "An antibody–drug conjugate like trastuzumab deruxtecan delivers…", o: ["A radioactive isotope", "A cytotoxic payload to HER2-expressing cells", "A cytokine", "An siRNA"], a: 1, e: "The antibody targets the cell and a topoisomerase I inhibitor payload kills it. Its membrane-permeable payload also kills neighboring cells (bystander effect)." },
  { id: "q37", t: "Immunology", q: "MHC class I presents peptides to ___ T cells.", o: ["CD4+", "CD8+", "γδ only", "NKT only"], a: 1, e: "Class I (on almost all nucleated cells) shows cytosolic peptides of 8–10 amino acids to CD8+ T cells. Class II on antigen-presenting cells shows peptides to CD4+ T cells." },
  { id: "q38", t: "Immunology", q: "Pembrolizumab and nivolumab block…", o: ["CTLA-4", "PD-1", "LAG-3", "PD-L1"], a: 1, e: "They are anti-PD-1. Ipilimumab is anti-CTLA-4, atezolizumab is anti-PD-L1, and relatlimab is anti-LAG-3." },
  { id: "q39", t: "Immunology", q: "The first approved CAR-T therapies target…", o: ["CD20", "CD19", "BCMA", "HER2"], a: 1, e: "Tisagenlecleucel and axicabtagene target CD19 on B-cell malignancies. BCMA CAR-Ts came later for myeloma. Cytokine release syndrome is a key toxicity." },
  { id: "q40", t: "Immunology", q: "Which antibody isotype crosses the placenta?", o: ["IgM", "IgA", "IgG", "IgE"], a: 2, e: "IgG is carried across the placenta by FcRn. IgM is the first isotype in a primary response; IgA protects mucosa." },
  { id: "q41", t: "Immunology", q: "Class switching and somatic hypermutation both require…", o: ["RAG1/2", "AID", "TdT", "Perforin"], a: 1, e: "Activation-induced cytidine deaminase deaminates C to U in DNA. RAG1/2 do V(D)J recombination; their loss causes SCID." },
  { id: "q42", t: "Immunology", q: "The master transcription factor of regulatory T cells is…", o: ["T-bet", "GATA3", "RORγt", "FOXP3"], a: 3, e: "FOXP3 mutations cause IPEX syndrome. T-bet marks Th1, GATA3 Th2, and RORγt Th17." },
  { id: "q43", t: "Immunology", q: "TLR4 recognizes…", o: ["Double-stranded RNA", "Lipopolysaccharide", "Unmethylated CpG DNA", "Flagellin"], a: 1, e: "TLR4 senses LPS from Gram-negative bacteria. TLR3 senses dsRNA, TLR9 CpG DNA, and TLR5 flagellin." },
  { id: "q44", t: "Pharmacology", q: "A drug given repeatedly reaches steady state after about…", o: ["1 half-life", "2 half-lives", "4–5 half-lives", "10 half-lives"], a: 2, e: "After 4–5 half-lives the level is above 94% of steady state, whatever the dose." },
  { id: "q45", t: "Pharmacology", q: "A strong CYP3A4 inhibitor (e.g. ketoconazole) given with a CYP3A4 substrate will…", o: ["Lower the substrate's levels", "Raise the substrate's levels", "Have no effect", "Only change its absorption"], a: 1, e: "Less metabolism means higher exposure and toxicity. Many kinase inhibitors are CYP3A4 substrates. Inducers like rifampin do the opposite." },
  { id: "q46", t: "Pharmacology", q: "An antibody name ending in -zumab is…", o: ["Fully mouse", "Chimeric", "Humanized", "Fully human"], a: 2, e: "-omab is mouse, -ximab chimeric, -zumab humanized, -umab fully human (older naming system)." },
  { id: "q47", t: "Pharmacology", q: "IC50 is…", o: ["The dose that kills 50% of animals", "The concentration that gives 50% inhibition in an assay", "The plasma half-life", "The maximum tolerated dose"], a: 1, e: "IC50 depends on assay conditions; for competitive inhibitors, Ki is the more fundamental measure." },
  { id: "q48", t: "Clinical", q: "A phase I oncology trial is mainly designed to find…", o: ["Whether the drug beats standard of care", "Safety and the recommended phase 2 dose", "Long-term side effects after approval", "Cost-effectiveness"], a: 1, e: "Phase I escalates dose (e.g. 3+3) for safety and pharmacokinetics; phase II looks for activity; phase III compares against standard of care; phase IV follows after approval." },
  { id: "q49", t: "Clinical", q: "A hazard ratio of 0.70 for overall survival means…", o: ["70% of treated patients survived", "About 30% lower risk of death at any given time with treatment", "Survival is 30% longer", "30% of patients responded"], a: 1, e: "The HR compares instantaneous event rates; it does not directly say how much longer median survival is." },
  { id: "q50", t: "Clinical", q: "Intention-to-treat analysis means patients are analyzed…", o: ["Only if they completed treatment", "In the group they were randomized to, whatever happened next", "By the treatment they actually got", "Only if they had a response"], a: 1, e: "ITT keeps the benefits of randomization and avoids bias from dropouts or crossovers." },
  { id: "q51", t: "Clinical", q: "Sensitivity of a diagnostic test is…", o: ["TN / (TN + FP)", "TP / (TP + FN)", "TP / (TP + FP)", "TN / (TN + FN)"], a: 1, e: "Sensitivity is the share of people with the disease who test positive. Specificity is TN/(TN+FP); positive predictive value is TP/(TP+FP)." },
  { id: "q52", t: "Clinical", q: "A p-value of 0.03 means…", o: ["There's a 3% chance the null hypothesis is true", "Data this extreme would happen 3% of the time if the null were true", "The effect is large", "97% chance the result will replicate"], a: 1, e: "A p-value is about the data assuming the null, not the probability the null is true, and says nothing about effect size." },
  { id: "q53", t: "Clinical", q: "Kaplan–Meier curves handle patients lost to follow-up by…", o: ["Dropping them", "Counting them as deaths", "Censoring them at their last known time", "Imputing their survival"], a: 2, e: "Censored patients count as at risk until they leave, and are marked as ticks on the curve." },
  { id: "q54", t: "Clinical", q: "Testing 20 independent hypotheses at α = 0.05, the Bonferroni threshold for each is…", o: ["0.05", "0.01", "0.0025", "0.001"], a: 2, e: "0.05 / 20 = 0.0025. It controls family-wise error but is conservative; FDR methods (Benjamini–Hochberg) are less strict." },
  { id: "q55", t: "Clinical", q: "A companion diagnostic is…", o: ["Any lab test done with a drug", "A test needed to pick patients for a specific therapy", "A test for side effects", "An imaging scan"], a: 1, e: "Examples: PD-L1 IHC for some pembrolizumab uses, HER2 testing for trastuzumab, and EGFR mutation testing for osimertinib." },
  { id: "q56", t: "Molecular", q: "Mitochondrial DNA is inherited…", o: ["From both parents equally", "Mostly from the mother", "Mostly from the father", "Only in males"], a: 1, e: "Sperm mitochondria are usually eliminated. Heteroplasmy explains why severity varies among siblings." },
  { id: "q57", t: "Molecular", q: "Splicing removes introns that almost always begin with ___ and end with ___.", o: ["AG … GU", "GU … AG", "AU … AC", "GC … CG"], a: 1, e: "The GU–AG rule; the branch point A attacks the 5′ splice site to form a lariat. Rare U12 introns use AU–AC." },
  { id: "q58", t: "Immunology", q: "V(D)J recombination depends on…", o: ["AID", "RAG1 and RAG2", "Topoisomerase II", "Telomerase"], a: 1, e: "RAG1/2 cut at recombination signal sequences; NHEJ joins the ends and TdT adds N nucleotides for diversity." },
  { id: "q59", t: "Cancer", q: "HPV E6 and E7 drive cervical cancer by inactivating…", o: ["E6: RB, E7: p53", "E6: p53, E7: RB", "Both: PTEN", "Both: APC"], a: 1, e: "E6 sends p53 for degradation through E6AP; E7 binds RB and frees E2F. p16 rises as a marker of HPV-driven tumors." },
  { id: "q60", t: "Pharmacology", q: "Venetoclax works by…", o: ["Inhibiting BTK", "Mimicking BH3-only proteins to block BCL-2", "Blocking the proteasome", "Inhibiting CDK4/6"], a: 1, e: "Freeing BIM from BCL-2 triggers apoptosis in CLL and AML. Tumor lysis syndrome is the key early risk." },
];

/** Today's questions: up to two you missed before, then the next new ones in a fixed shuffled order. */
export function quizFor(iso, missed = [], count = 6) {
  const order = [...QUESTIONS];
  const r = rng("bio-quiz-order");
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const again = missed.map((id) => QUESTIONS.find((q) => q.id === id)).filter(Boolean).slice(0, 2);
  const start = (dayNumber(iso) * (count - again.length)) % order.length;
  const fresh = [];
  for (let i = 0; fresh.length < count - again.length && i < order.length; i++) {
    const q = order[(start + i) % order.length];
    if (!again.includes(q)) fresh.push(q);
  }
  // shuffle the answer order too, the same way each day
  const r2 = rng(`bio-quiz-${iso}`);
  return [...again.map((q) => ({ ...q, again: true })), ...fresh].map((q) => {
    const idx = q.o.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return { ...q, o: idx.map((i) => q.o[i]), a: idx.indexOf(q.a) };
  });
}
