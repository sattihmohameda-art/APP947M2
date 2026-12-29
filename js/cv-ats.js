(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CvAts = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SECTORS = [
    {
      id: 'transport',
      label: 'Transport, Chauffeur & Livraison',
      triggers: [
        'chauffeur', 'livreur', 'conducteur', 'routier', 'messagerie', 'coursier', 'transport',
        'camion', 'poids lourd', 'super lourd', 'pl', 'spl', 'vtc', 'taxi', 'ambulance', 'ambulancier',
        'benne', 'grumier', 'citerne', 'demenageur', 'navette',
      ],
      keywords: [
        'Conduite PL / SPL',
        'FIMO / FCO à jour',
        'Carte conducteur numérique',
        'Éco-conduite',
        'Arrimage et sanglage',
        'Livraison tournées',
        'Lettres de voiture (CMR)',
        'Contrôle sécurité véhicule',
        'Respect des délais',
        'Réglementation RSE',
        'Gestion des tournées',
        'Manutention',
        'Relation client',
        'Suivi GPS / Scanner',
        'Ponctualité',
      ],
    },
    {
      id: 'logistique',
      label: 'Logistique, Entrepôt & Cariste',
      triggers: [
        'preparateur', 'cariste', 'magasinier', 'logistique', 'entrepot', 'caces', 'manutentionnaire',
        'agent de quai', 'quai', 'receptionnaire', 'expedition', 'stock', 'approvisionneur', 'commandes',
      ],
      keywords: [
        'CACES 1 - 3 - 5',
        'Préparation de commandes',
        'Picking / Packing',
        'Scan / Douchette RF',
        'Gestion des stocks',
        'Inventaire',
        'Réception & Expédition',
        'Chargement / Déchargement',
        'Filmage palette',
        'Logiciel WMS / ERP',
        'Sécurité en entrepôt',
        'Port de charges',
        'Contrôle conformité colis',
        'Rigueur',
      ],
    },
    {
      id: 'commerce',
      label: 'Commerce, Vente & Grande Distribution',
      triggers: [
        'vendeur', 'vendeuse', 'conseiller', 'caissier', 'caissiere', 'hote', 'commerce', 'magasin',
        'rayon', 'commercial', 'boutique', 'grande distribution', 'employe libre service', 'els',
        'charge de clientele', 'teleconseiller',
      ],
      keywords: [
        'Accueil client',
        'Conseil et vente',
        'Encaissement',
        'Mise en rayon / Merchandising',
        'Fidélisation client',
        'Gestion des réassorts',
        'Vente additionnelle',
        'Tenue de caisse',
        'Étiquetage & Balisage prix',
        'Gestion des réclamations',
        'Atteinte des objectifs',
        'Inventaire magasin',
        'Sens du service',
      ],
    },
    {
      id: 'btp',
      label: 'BTP, Chantier & Artisanat',
      triggers: [
        'macon', 'btp', 'chantier', 'peintre', 'plombier', 'menuisier', 'couvreur', 'carreleur',
        'plaquiste', 'batiment', 'terrassement', 'manoeuvre', 'coffreur', 'ferrailleur', 'charpentier',
        'travaux publics', 'conducteur engin',
      ],
      keywords: [
        'Lecture de plans',
        'Gros œuvre / Second œuvre',
        'Outillage électroportatif',
        'Respect normes EPI / Sécurité',
        'Travail en hauteur',
        'Préparation de chantier',
        'Coffrage / Coulage béton',
        'Finitions soignées',
        'Travail d\'équipe chantier',
        'CACES engins de chantier',
        'Nettoyage fin de chantier',
        'Rigueur technique',
      ],
    },
    {
      id: 'electricite',
      label: 'Électricité, Maintenance & Technique',
      triggers: [
        'electricien', 'technicien', 'maintenance', 'electromecanicien', 'depanneur', 'installateur',
        'chauffagiste', 'frigoriste', 'climaticien', 'automatisme', 'domotique', 'fibre', 'monteur',
      ],
      keywords: [
        'Habilitation électrique B1V / BR / BC',
        'Lecture schémas électriques',
        'Diagnostic de panne',
        'Maintenance préventive & curative',
        'Câblage / Raccordement',
        'Dépannage terrain',
        'Normes NF C 15-100',
        'Appareils de mesure (Multimètre)',
        'Consignation / Sécurité',
        'Rédaction rapport d\'intervention',
        'Autonomie technique',
      ],
    },
    {
      id: 'mecanique',
      label: 'Mécanique, Automobile & Industrie',
      triggers: [
        'mecanicien', 'garagiste', 'carrossier', 'operateur', 'production', 'soudeur', 'usineur',
        'industrie', 'regleur', 'tourneur', 'fraiseur', 'controleur qualite', 'agent de fabrication',
      ],
      keywords: [
        'Diagnostic électronique / Valise',
        'Entretien courant & révisions',
        'Mécanique générale / Poids lourds',
        'Contrôle qualité',
        'Conduite de ligne / Machine',
        'Lecture de plans techniques',
        'Respect cadences & sécurité',
        'Maintenance 1er niveau',
        'Outillage mécanique',
        'Précision et rigueur',
      ],
    },
    {
      id: 'restauration',
      label: 'Restauration, Cuisine & Hôtellerie',
      triggers: [
        'serveur', 'serveuse', 'cuisinier', 'chef', 'commis', 'barman', 'barmaid', 'plongeur',
        'boulanger', 'patissier', 'receptionniste', 'hotel', 'restaurant', 'employe polyvalent',
        'equipier', 'restauration',
      ],
      keywords: [
        'Normes HACCP / Hygiène alimentaire',
        'Service en salle',
        'Prise de commandes',
        'Préparation & dressage',
        'Gestion du coup de feu',
        'Encaissement',
        'Accueil clientèle',
        'Nettoyage poste de travail',
        'Rotation stocks (FIFO / DLC)',
        'Dynamisme et rapidité',
      ],
    },
    {
      id: 'securite',
      label: 'Sécurité, Prévention & Surveillance',
      triggers: [
        'securite', 'ssiap', 'cnaps', 'gardien', 'surveillance', 'agent de prevention',
        'agent de securite', 'rondier', 'maitre chien', 'cynophile',
      ],
      keywords: [
        'Carte professionnelle CNAPS à jour',
        'SSIAP 1 / 2',
        'Rondes de surveillance',
        'Contrôle d\'accès & filtrage',
        'Gestion des conflits',
        'Rédaction main courante',
        'Vidéosurveillance',
        'SST (Sauveteur Secouriste du Travail)',
        'Prévention incendie',
        'Sang-froid et vigilance',
      ],
    },
    {
      id: 'proprete',
      label: 'Propreté, Entretien & Espaces verts',
      triggers: [
        'nettoyage', 'menage', 'proprete', 'jardinier', 'paysagiste', 'agent d entretien',
        'technicien de surface', 'espaces verts', 'elagueur',
      ],
      keywords: [
        'Techniques de bionettoyage',
        'Autolaveuse / Monobrosse',
        'Protocoles d\'hygiène',
        'Tri sélectif & déchets',
        'Dosage produits d\'entretien',
        'Entretien locaux et vitrerie',
        'Discrétion et ponctualité',
        'Autonomie',
      ],
    },
    {
      id: 'admin',
      label: 'Administratif, Accueil & Gestion',
      triggers: [
        'assistant', 'assistante', 'secretaire', 'administratif', 'accueil', 'comptable', 'rh',
        'gestionnaire', 'agent administratif', 'standardiste', 'ressources humaines',
      ],
      keywords: [
        'Pack Office (Word, Excel)',
        'Accueil physique et téléphonique',
        'Gestion des plannings',
        'Saisie et classement de dossiers',
        'Facturation & Devis',
        'Rédaction de courriers & e-mails',
        'Confidentialité',
        'Organisation et rigueur',
        'Relation clients / fournisseurs',
      ],
    },
    {
      id: 'tech',
      label: 'Informatique, Web & Support Tech',
      triggers: [
        'developpeur', 'informatique', 'web', 'data', 'support', 'reseau', 'devops',
        'helpdesk', 'integrateur', 'technicien it', 'programmeur',
      ],
      keywords: [
        'Support utilisateurs N1 / N2',
        'JavaScript / HTML / CSS',
        'Base de données SQL',
        'Dépannage matériel & réseau',
        'Git / Gestion de version',
        'Maintenance applicative',
        'Cybersécurité / Bonnes pratiques',
        'Autonomie technique',
        'Résolution d\'incidents',
      ],
    },
    {
      id: 'sante',
      label: 'Santé, Aide à la personne & Social',
      triggers: [
        'aide soignant', 'infirmier', 'auxiliaire', 'accompagnant', 'petite enfance', 'avs',
        'atsem', 'ash', 'aide a domicile', 'medical', 'ambulancier',
      ],
      keywords: [
        'Accompagnement aux gestes quotidiens',
        'Écoute et bienveillance',
        'Hygiène et soins de confort',
        'Protocoles d\'hygiène & sécurité',
        'Travail en équipe pluridisciplinaire',
        'Patience et adaptabilité',
        'Secret professionnel',
        'Transmission des informations',
      ],
    },
  ];

  const UNIVERSAL_KEYWORDS = [
    'Ponctualité',
    'Rigueur et sérieux',
    'Esprit d\'équipe',
    'Autonomie',
    'Adaptabilité',
    'Polyvalence',
    'Sens des responsabilités',
    'Gestion des priorités',
    'Respect des consignes de sécurité',
    'Dynamisme',
  ];

  const FR_STOPWORDS = new Set([
    'avec', 'pour', 'dans', 'vous', 'nous', 'votre', 'notre', 'leurs', 'cette', 'sont', 'etre', 'avoir',
    'faire', 'plus', 'sous', 'entre', 'vers', 'chez', 'sans', 'tout', 'tous', 'toute', 'toutes',
    'elle', 'elles', 'ils', 'mais', 'donc', 'alors', 'comme', 'ainsi', 'tres', 'bien', 'bon', 'bonne',
    'poste', 'profil', 'recherche', 'recherchons', 'mission', 'missions', 'entreprise', 'societe',
    'experience', 'souhaitee', 'requise', 'cdi', 'cdd', 'interim', 'temps', 'plein', 'partiel',
    'salaire', 'brut', 'mensuel', 'france', 'lieu', 'travail', 'equipe', 'jour', 'semaine', 'mois',
    'candidat', 'candidature', 'rejoindre', 'offrons', 'avantage', 'avantages', 'permis', 'secteur',
    'selon', 'afin', 'grace', 'aussi', 'soit', 'dont', 'deux', 'trois', 'annees', 'annee', 'minimum',
    'niveau', 'debutant', 'accepte', 'acceptee', 'h/f', 'hf', 'f/h', 'disponible', 'immediatement',
  ]);

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9+/ ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function detectSector(jobTitle, summaryText = '') {
    const hay = normalizeText(`${jobTitle || ''} ${summaryText || ''}`);
    if (!hay) return null;

    let bestSector = null;
    let bestScore = 0;

    for (const sec of SECTORS) {
      let score = 0;
      for (const trig of sec.triggers) {
        const normTrig = normalizeText(trig);
        if (!normTrig) continue;
        if (hay.includes(normTrig)) {
          score += normTrig.includes(' ') ? 3 : 2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestSector = sec;
      }
    }

    return bestScore > 0 ? bestSector : null;
  }

  function suggestKeywordsForJob(jobTitle, summaryText = '') {
    const sector = detectSector(jobTitle, summaryText);
    const seen = new Set();
    const suggestions = [];

    const pushUnique = (kw) => {
      const n = normalizeText(kw);
      if (!n || seen.has(n)) return;
      seen.add(n);
      suggestions.push(kw);
    };

    if (sector) {
      sector.keywords.forEach(pushUnique);
    }
    UNIVERSAL_KEYWORDS.forEach(pushUnique);

    return {
      sectorId: sector ? sector.id : 'general',
      sectorLabel: sector ? sector.label : 'Profil général & Qualités RH',
      suggestions,
    };
  }

  function collectCvText(cv) {
    if (!cv || typeof cv !== 'object') return '';
    const parts = [
      cv.jobTitle,
      cv.drivingLicense,
      cv.summary,
      ...(Array.isArray(cv.permits) ? cv.permits : []),
      ...(Array.isArray(cv.skills) ? cv.skills : []),
      ...(Array.isArray(cv.languages) ? cv.languages : []),
      ...(Array.isArray(cv.atsKeywords) ? cv.atsKeywords : []),
    ];
    for (const j of cv.jobs || []) {
      parts.push(j.role, j.company, j.description);
    }
    for (const ed of cv.education || []) {
      parts.push(ed.degree, ed.school, ed.description);
    }
    return normalizeText(parts.filter(Boolean).join(' '));
  }

  function analyzeJobOffer(offerText, cv) {
    const rawOffer = String(offerText || '');
    const normOffer = normalizeText(rawOffer);
    if (!normOffer) {
      return { allDetected: [], present: [], missing: [], matchPercent: 0 };
    }

    const cvNorm = collectCvText(cv);
    const detected = [];
    const seen = new Set();

    const addCandidate = (label) => {
      const n = normalizeText(label);
      if (!n || n.length < 2 || seen.has(n)) return;
      seen.add(n);
      detected.push(label);
    };

    // 1. Match known domain keywords & phrases appearing in the offer
    const allKnown = [];
    for (const sec of SECTORS) {
      allKnown.push(...sec.keywords, ...sec.triggers);
    }
    allKnown.push(...UNIVERSAL_KEYWORDS);

    for (const kw of allKnown) {
      const n = normalizeText(kw);
      if (!n || n.length < 3) continue;
      // Split slash options like "PL / SPL" or check full normalized phrase
      if (normOffer.includes(n)) {
        addCandidate(kw);
      } else if (kw.includes('/')) {
        for (const sub of kw.split('/').map((s) => s.trim())) {
          const ns = normalizeText(sub);
          if (ns.length >= 3 && normOffer.includes(ns)) {
            addCandidate(sub);
          }
        }
      }
    }

    // 2. Also match uppercase certifications/acronyms in raw offer (e.g. CACES, FIMO, FCO, ADR, HACCP, SSIAP, CNAPS, B1V, SQL, ERP, WMS)
    const acronymMatches = rawOffer.match(/\b[A-Z0-9]{2,8}(?:[-/][A-Z0-9]{1,5})*\b/g) || [];
    for (const acr of acronymMatches) {
      if (/^(CDI|CDD|EUR|CHF|SMS|TEL|URL|PDF|ANS|REF|FAQ)$/.test(acr)) continue;
      addCandidate(acr);
    }

    // 3. Extract frequent meaningful words from offer text
    const wordCounts = new Map();
    const rawWords = rawOffer
      .replace(/[’']/g, ' ')
      .split(/[^a-zA-ZÀ-ÿ0-9-]+/)
      .filter((w) => w.length >= 4 && w.length <= 28);

    for (const w of rawWords) {
      const nw = normalizeText(w);
      if (!nw || nw.length < 4 || FR_STOPWORDS.has(nw) || /^\d+$/.test(nw)) continue;
      const entry = wordCounts.get(nw) || { raw: w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(), count: 0 };
      entry.count += 1;
      wordCounts.set(nw, entry);
    }

    const sortedFreq = Array.from(wordCounts.values())
      .filter((e) => e.count >= 2 || e.raw.length >= 7)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
    for (const item of sortedFreq) {
      addCandidate(item.raw);
    }

    const capped = detected.slice(0, 24);
    const present = [];
    const missing = [];
    for (const term of capped) {
      const n = normalizeText(term);
      if (cvNorm.includes(n)) present.push(term);
      else missing.push(term);
    }

    const total = capped.length;
    const matchPercent = total > 0 ? Math.round((present.length / total) * 100) : 0;

    return {
      allDetected: capped,
      present,
      missing,
      matchPercent,
    };
  }

  return {
    SECTORS,
    UNIVERSAL_KEYWORDS,
    detectSector,
    suggestKeywordsForJob,
    analyzeJobOffer,
  };
}));