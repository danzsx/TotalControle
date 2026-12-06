import {
  getActiveStudyDaysCount,
  getCompletedContentsCount,
  getOvercomeErrorsCount,
  getTotalExercisesCorrect,
  getTotalExercisesDone,
  getTotalReviewsCount,
  getTotalStudiedMinutes,
} from '../metrics';
import type {
  CardThemeDefinition,
  CollectibleCard,
} from '../types';

export const CHESS_THEME: CardThemeDefinition = {
  id: 'xadrez',
  name: 'Mestres do Xadrez',
  subtitle: 'Peças, Lendas e Aberturas',
  description:
    'Ilustrações clássicas celebrando as seis peças do tabuleiro, os grandes campeões da história e as aberturas que moldaram a teoria enxadrística.',
  badgeLabel: 'Tema Xadrez',
  accentGradient: 'from-[#475569] via-[#1E293B] to-[#0F172A]',
  categories: [
    {
      id: 'pecas',
      label: 'Peças',
      description: 'As seis forças fundamentais que definem o combate nas 64 casas.',
    },
    {
      id: 'jogadores',
      label: 'Jogadores Históricos',
      description: 'Campeões mundiais e gênios imortais que revolucionaram o xadrez.',
    },
    {
      id: 'aberturas',
      label: 'Aberturas & Defesas',
      description: 'Sistemas clássicos e ideias estratégicas desde os primeiros lances.',
    },
  ],
};

export const CHESS_CARDS: CollectibleCard[] = [
  // =========================================================================
  // PEÇAS
  // =========================================================================
  {
    id: 'chess-king',
    number: '#001',
    themeId: 'xadrez',
    categoryId: 'pecas',
    name: 'O Rei',
    subtitle: 'O Coração do Tabuleiro',
    rarity: 'epica',
    reference: 'Valor: Inestimável · 1 casa em qualquer direção',
    imageUrl: './cards/chess/king.jpg',
    artwork: {
      title: 'Soberano das 64 Casas',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Série Clássica',
      museum: 'Acervo Mestres do Xadrez',
    },
    quote:
      '“O Rei é uma peça de combate; use-o com coragem nos finais.”',
    lore:
      'Toda a batalha no xadrez gira em torno de proteger o próprio Rei e cercar o adversário. Vulnerável na abertura e protegido pelo roque, o monarca desperta nos finais como uma força ativa capaz de decidir a partida.',
    attributes: [
      { label: 'Soberania', value: 99 },
      { label: 'Final', value: 94 },
      { label: 'Defesa', value: 92 },
    ],
    achievement: {
      id: 'ach-chess-king',
      title: 'Segurança do Rei',
      description: 'Complete 1 ciclo inteiro de estudos ou acumule 180 minutos.',
      hint: 'Finalize um ciclo completo ou alcance 3 horas de estudo focado.',
      evaluate: (ctx) => {
        const minutes = getTotalStudiedMinutes(ctx);
        const cycles = ctx.cycleState.completedCycles;
        return {
          current: cycles >= 1 ? 180 : minutes,
          target: 180,
        };
      },
    },
  },
  {
    id: 'chess-queen',
    number: '#002',
    themeId: 'xadrez',
    categoryId: 'pecas',
    name: 'A Dama',
    subtitle: 'Poder Supremo em Todas as Linhas',
    rarity: 'epica',
    reference: 'Valor: 9 pontos · Colunas, fileiras e diagonais',
    imageUrl: './cards/chess/queen.jpg',
    artwork: {
      title: 'A Soberana das Diagonais',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Série Clássica',
      museum: 'Acervo Mestres do Xadrez',
    },
    quote:
      '“Onde a Dama reina no centro, o tabuleiro inteiro sente sua pressão.”',
    lore:
      'Combinando o alcance da Torre e do Bispo, a Dama é a peça mais poderosa do jogo. Introduzida com seus movimentos modernos no final do século XV, transformou o xadrez em um duelo dinâmico de ataques fulminantes.',
    attributes: [
      { label: 'Ataque', value: 99 },
      { label: 'Mobilidade', value: 98 },
      { label: 'Tática', value: 96 },
    ],
    achievement: {
      id: 'ach-chess-queen',
      title: 'Domínio da Dama',
      description: 'Conclua 15 tópicos de conteúdo em suas trilhas de estudo.',
      hint: 'Marque conteúdos como concluídos ao dominar cada tópico.',
      evaluate: (ctx) => ({
        current: getCompletedContentsCount(ctx),
        target: 15,
      }),
    },
  },
  {
    id: 'chess-rook',
    number: '#003',
    themeId: 'xadrez',
    categoryId: 'pecas',
    name: 'A Torre',
    subtitle: 'Fortaleza das Colunas Abertas',
    rarity: 'rara',
    reference: 'Valor: 5 pontos · Colunas e fileiras',
    imageUrl: './cards/chess/rook.jpg',
    artwork: {
      title: 'Torre Staunton (Fotografia Real)',
      artist: 'Michael Maggs',
      year: 'Acervo CC BY-SA',
      museum: 'Wikimedia Commons',
    },
    quote:
      '“Torres pertencem às colunas abertas e à temida sétima fileira.”',
    lore:
      'Símbolo de solidez e alcance retilíneo, a Torre atua ao lado do Rei no roque e cresce em poder conforme o tabuleiro se abre. Duas torres conectadas formam uma máquina implacável de ataque e controle posicional.',
    attributes: [
      { label: 'Solidez', value: 95 },
      { label: 'Alcance', value: 92 },
      { label: 'Final', value: 93 },
    ],
    achievement: {
      id: 'ach-chess-rook',
      title: 'Coluna Aberta',
      description: 'Conclua 3 sessões completas (sem pular) de estudo focado.',
      hint: 'Finalize 3 sessões inteiras no cronômetro do Ciclo ou da Trilha.',
      evaluate: (ctx) => ({
        current: ctx.sessions.filter((s) => s.status === 'completed').length,
        target: 3,
      }),
    },
  },
  {
    id: 'chess-bishop',
    number: '#004',
    themeId: 'xadrez',
    categoryId: 'pecas',
    name: 'O Bispo',
    subtitle: 'Precisão Cirúrgica nas Diagonais',
    rarity: 'rara',
    reference: 'Valor: 3 pontos · Longo alcance diagonal',
    imageUrl: './cards/chess/bishop.jpg',
    artwork: {
      title: 'Lâmina da Grande Diagonal',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Série Clássica',
      museum: 'Acervo Mestres do Xadrez',
    },
    quote:
      '“O par de bispos em posições abertas é uma vantagem que ecoa até o final.”',
    lore:
      'Cada Bispo percorre exclusivamente casas de uma única cor, mas juntos o par de bispos cobre todo o tabuleiro à distância. Em fianchetto ou apontando para o roque inimigo, dita o ritmo estratégico com elegância.',
    attributes: [
      { label: 'Precisão', value: 93 },
      { label: 'Alcance', value: 94 },
      { label: 'Harmonia', value: 91 },
    ],
    achievement: {
      id: 'ach-chess-bishop',
      title: 'Par de Bispos',
      description: 'Organize pelo menos 2 disciplinas em seu plano de estudos.',
      hint: 'Adicione disciplinas na aba Trilha para equilibrar sua preparação.',
      evaluate: (ctx) => ({
        current: ctx.disciplines.length,
        target: 2,
      }),
    },
  },
  {
    id: 'chess-knight',
    number: '#005',
    themeId: 'xadrez',
    categoryId: 'pecas',
    name: 'O Cavalo',
    subtitle: 'O Salto Imprevisível em L',
    rarity: 'rara',
    reference: 'Valor: 3 pontos · Única peça que salta',
    imageUrl: './cards/chess/knight.jpg',
    artwork: {
      title: 'O Garfo do Cavalo',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Série Clássica',
      museum: 'Acervo Mestres do Xadrez',
    },
    quote:
      '“Um Cavalo bem ancorado no centro vale tanto quanto uma Torre.”',
    lore:
      'Capaz de saltar sobre qualquer bloqueio e alternar de cor a cada lance, o Cavalo brilha em posições fechadas e tramas táticas. Seus garfos duplos e triplos costumam surpreender até jogadores experientes.',
    attributes: [
      { label: 'Tática', value: 95 },
      { label: 'Criatividade', value: 96 },
      { label: 'Surpresa', value: 94 },
    ],
    achievement: {
      id: 'ach-chess-knight',
      title: 'Garfo Tático',
      description: 'Resolva pelo menos 20 exercícios registrados nas trilhas.',
      hint: 'Registre exercícios feitos nos conteúdos das suas trilhas.',
      evaluate: (ctx) => ({
        current: getTotalExercisesDone(ctx),
        target: 20,
      }),
    },
  },
  {
    id: 'chess-pawn',
    number: '#006',
    themeId: 'xadrez',
    categoryId: 'pecas',
    name: 'O Peão',
    subtitle: 'A Alma do Xadrez',
    rarity: 'comum',
    reference: 'Valor: 1 ponto · Promoção na 8ª fileira',
    imageUrl: './cards/chess/pawn.jpg',
    artwork: {
      title: 'A Promessa da Oitava Fileira',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Série Clássica',
      museum: 'Acervo Mestres do Xadrez',
    },
    quote:
      '“Os peões são a alma do xadrez.” — François-André Danican Philidor',
    lore:
      'Modesto no passo, mas impossível de recuar, o Peão define o esqueleto estratégico de toda partida. E aquele que persevera até a última fileira conquista a glória máxima: transformar-se em uma nova Dama.',
    attributes: [
      { label: 'Resiliência', value: 94 },
      { label: 'Estrutura', value: 92 },
      { label: 'Potencial', value: 95 },
    ],
    achievement: {
      id: 'ach-chess-pawn',
      title: 'Primeiro Lance',
      description: 'Inicie sua jornada de aprendizagem no TotalControle.',
      hint: 'Disponível automaticamente ao iniciar seu primeiro objetivo de estudos.',
      evaluate: (ctx) => ({
        current: Math.max(1, ctx.exams.length),
        target: 1,
      }),
    },
  },

  // =========================================================================
  // JOGADORES HISTÓRICOS (LENDÁRIAS: MAGNUS CARLSEN & BOBBY FISCHER)
  // =========================================================================
  {
    id: 'chess-magnus-carlsen',
    number: '#007',
    themeId: 'xadrez',
    categoryId: 'jogadores',
    name: 'Magnus Carlsen',
    subtitle: 'O Mozart do Xadrez',
    rarity: 'lendaria',
    reference: 'Campeão Mundial (2013–2023) · Peak Elo 2882',
    imageUrl: './cards/chess/magnus-carlsen.jpg',
    artwork: {
      title: 'Retrato de Magnus Carlsen',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Era Moderna',
      museum: 'Galeria dos Campeões Mundiais',
    },
    quote:
      '“Algumas pessoas acham que se o oponente joga uma bela partida, está tudo bem perder. Eu não.”',
    lore:
      'Dono do maior rating FIDE da história (2882) e pentacampeão mundial clássico, além de múltiplos títulos no rápido e blitz, o norueguês revolucionou o xadrez moderno com intuição sobrenatural e técnica implacável nos finais.',
    attributes: [
      { label: 'Intuição', value: 99 },
      { label: 'Finais', value: 99 },
      { label: 'Consistência', value: 98 },
    ],
    achievement: {
      id: 'ach-chess-magnus',
      title: 'Rating de Lenda',
      description: 'Acumule 600 minutos (10 horas) totais de estudo focado.',
      hint: 'Conclua sessões de estudo pelo Ciclo ou pela Trilha até somar 10 horas.',
      evaluate: (ctx) => ({
        current: getTotalStudiedMinutes(ctx),
        target: 600,
      }),
    },
  },
  {
    id: 'chess-bobby-fischer',
    number: '#008',
    themeId: 'xadrez',
    categoryId: 'jogadores',
    name: 'Bobby Fischer',
    subtitle: 'O Gênio de Reykjavik 1972',
    rarity: 'lendaria',
    reference: '11º Campeão Mundial · Match do Século (1972)',
    imageUrl: './cards/chess/bobby-fischer.jpg',
    artwork: {
      title: 'Retrato de Bobby Fischer',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Reykjavik, 1972',
      museum: 'Galeria dos Campeões Mundiais',
    },
    quote:
      '“O xadrez exige controle total.”',
    lore:
      'Prodígio americano que venceu o Campeonato dos EUA aos 14 anos e marcou 20 vitórias consecutivas contra a elite mundial rumo ao título de 1972 em Reykjavik. Sua clareza cristalina e busca obsessiva pela verdade no tabuleiro mudaram o jogo para sempre.',
    attributes: [
      { label: 'Cálculo', value: 99 },
      { label: 'Precisão', value: 99 },
      { label: 'Vontade', value: 98 },
    ],
    achievement: {
      id: 'ach-chess-fischer',
      title: 'Perfeição de Reykjavik',
      description: 'Alcance 100 acertos acumulados em exercícios nas trilhas.',
      hint: 'Pratique questões nos conteúdos e registre seus acertos até chegar a 100.',
      evaluate: (ctx) => ({
        current: getTotalExercisesCorrect(ctx),
        target: 100,
      }),
    },
  },
  {
    id: 'chess-garry-kasparov',
    number: '#009',
    themeId: 'xadrez',
    categoryId: 'jogadores',
    name: 'Garry Kasparov',
    subtitle: 'A Fera de Baku',
    rarity: 'epica',
    reference: '13º Campeão Mundial (1985–2000)',
    imageUrl: './cards/chess/garry-kasparov.jpg',
    artwork: {
      title: 'Retrato de Garry Kasparov',
      artist: 'Coleção Ilustrada TotalControle',
      year: '1985–2000',
      museum: 'Galeria dos Campeões Mundiais',
    },
    quote:
      '“A tática é saber o que fazer quando há algo a fazer; a estratégia é saber o que fazer quando não há nada a fazer.”',
    lore:
      'Mais jovem campeão mundial indiscutível ao derrotar Karpov em 1985, Kasparov liderou o ranking mundial por mais de duas décadas. Uniu preparação profunda de aberturas com ataques dinâmicos de energia vulcânica.',
    attributes: [
      { label: 'Dinamismo', value: 98 },
      { label: 'Preparação', value: 97 },
      { label: 'Iniciativa', value: 98 },
    ],
    achievement: {
      id: 'ach-chess-kasparov',
      title: 'Iniciativa Implacável',
      description: 'Supere 5 erros registrados no Caderno de Erros.',
      hint: 'Revise seus erros e transforme falhas em pontos superados.',
      evaluate: (ctx) => ({
        current: getOvercomeErrorsCount(ctx),
        target: 5,
      }),
    },
  },
  {
    id: 'chess-capablanca',
    number: '#010',
    themeId: 'xadrez',
    categoryId: 'jogadores',
    name: 'José Raúl Capablanca',
    subtitle: 'A Máquina Humana do Xadrez',
    rarity: 'epica',
    reference: '3º Campeão Mundial (1921–1927)',
    imageUrl: './cards/chess/capablanca.jpg',
    artwork: {
      title: 'Retrato de José Raúl Capablanca',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Havana, 1921',
      museum: 'Galeria dos Campeões Mundiais',
    },
    quote:
      '“Você pode aprender muito mais com uma partida que perde do que com uma que vence.”',
    lore:
      'O gênio cubano ficou oito anos invicto em torneios de elite (1916–1924) graças a uma compreensão posicional quase intuitiva. Suas simplificações elegantes e finais impecáveis continuam sendo a maior escola de clareza estratégica.',
    attributes: [
      { label: 'Elegância', value: 98 },
      { label: 'Finais', value: 97 },
      { label: 'Clareza', value: 96 },
    ],
    achievement: {
      id: 'ach-chess-capablanca',
      title: 'Clareza Posicional',
      description: 'Realize 5 revisões em conteúdos da trilha ou no caderno de erros.',
      hint: 'Consolide o conhecimento registrando revisões periódicas.',
      evaluate: (ctx) => ({
        current: getTotalReviewsCount(ctx),
        target: 5,
      }),
    },
  },
  {
    id: 'chess-mikhail-tal',
    number: '#011',
    themeId: 'xadrez',
    categoryId: 'jogadores',
    name: 'Mikhail Tal',
    subtitle: 'O Mago de Riga',
    rarity: 'rara',
    reference: '8º Campeão Mundial (1960–1961)',
    imageUrl: './cards/chess/mikhail-tal.jpg',
    artwork: {
      title: 'Mikhail Tal (Fotografia Histórica)',
      artist: 'Acervo Fotográfico Histórico',
      year: '1982',
      museum: 'Wikimedia Commons',
    },
    quote:
      '“É preciso conduzir o oponente a uma floresta escura e profunda onde 2+2=5.”',
    lore:
      'Famoso por sacrifícios ousados e combinações de tirar o fôlego, Mikhail Tal conquistou o título mundial aos 23 anos. Suas partidas permanecem como o ápice da imaginação romântica e da coragem criativa no xadrez.',
    attributes: [
      { label: 'Imaginação', value: 99 },
      { label: 'Sacrifício', value: 97 },
      { label: 'Audácia', value: 98 },
    ],
    achievement: {
      id: 'ach-chess-tal',
      title: 'Sacrifício Brilhante',
      description: 'Supere seu primeiro erro no Caderno de Erros.',
      hint: 'Registre um erro e marque-o como superado após revisar.',
      evaluate: (ctx) => ({
        current: getOvercomeErrorsCount(ctx),
        target: 1,
      }),
    },
  },
  {
    id: 'chess-judit-polgar',
    number: '#012',
    themeId: 'xadrez',
    categoryId: 'jogadores',
    name: 'Judit Polgár',
    subtitle: 'A Maior Jogadora da História',
    rarity: 'epica',
    reference: 'Top 8 Mundial Absoluto · Peak Elo 2735',
    imageUrl: './cards/chess/judit-polgar.jpg',
    artwork: {
      title: 'Judit Polgár em Varsóvia (Fotografia Real)',
      artist: 'Przemysław Jahr',
      year: '2013',
      museum: 'Wikimedia Commons',
    },
    quote:
      '“O xadrez é 30 a 40 por cento psicologia; você joga contra a pessoa, não apenas contra as peças.”',
    lore:
      'Tornou-se Grande Mestre aos 15 anos — batendo o recorde de Bobby Fischer — e derrotou onze campeões mundiais em partidas clássicas e rápidas, incluindo Kasparov, Karpov, Anand e Carlsen, com um estilo agressivo e destemido.',
    attributes: [
      { label: 'Agressividade', value: 97 },
      { label: 'Coragem', value: 97 },
      { label: 'Tática', value: 96 },
    ],
    achievement: {
      id: 'ach-chess-polgar',
      title: 'Ritmo de Grande Mestre',
      description: 'Estude em pelo menos 5 dias distintos com sessões registradas.',
      hint: 'Mantenha consistência diária concluindo sessões em dias diferentes.',
      evaluate: (ctx) => ({
        current: getActiveStudyDaysCount(ctx),
        target: 5,
      }),
    },
  },

  // =========================================================================
  // ABERTURAS & DEFESAS FAMOSAS
  // =========================================================================
  {
    id: 'chess-sicilian-defense',
    number: '#013',
    themeId: 'xadrez',
    categoryId: 'aberturas',
    name: 'Defesa Siciliana',
    subtitle: 'O Contra-Ataque Mais Temido',
    rarity: 'epica',
    reference: '1.e4 c5 · Código ECO B20–B99',
    imageUrl: './cards/chess/sicilian-defense.jpg',
    artwork: {
      title: 'Confronto Assimétrico (1.e4 c5)',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Teoria Clássica & Moderna',
      museum: 'Atlas das Aberturas',
    },
    quote:
      '“Com 1...c5, as pretas não buscam igualdade: declaram luta aberta pela vitória.”',
    lore:
      'A resposta mais popular e combativa contra 1.e4 em todos os níveis. De variantes afiadas como Najdorf e Dragão até estruturas clássicas, a Siciliana cria posições assimétricas onde cada tempo conta na corrida de ataques.',
    attributes: [
      { label: 'Contra-Ataque', value: 98 },
      { label: 'Complexidade', value: 96 },
      { label: 'Dinamismo', value: 97 },
    ],
    achievement: {
      id: 'ach-chess-sicilian',
      title: 'Variante Najdorf',
      description: 'Alcance 40 acertos acumulados em exercícios nas trilhas.',
      hint: 'Continue resolvendo questões e registrando seus acertos.',
      evaluate: (ctx) => ({
        current: getTotalExercisesCorrect(ctx),
        target: 40,
      }),
    },
  },
  {
    id: 'chess-ruy-lopez',
    number: '#014',
    themeId: 'xadrez',
    categoryId: 'aberturas',
    name: 'Abertura Ruy López',
    subtitle: 'A Espanhola de Cinco Séculos',
    rarity: 'rara',
    reference: '1.e4 e5 2.Cf3 Cc6 3.Bb5 · ECO C60–C99',
    imageUrl: './cards/chess/ruy-lopez.jpg',
    artwork: {
      title: 'A Pressão Espanhola (3.Bb5)',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Século XVI',
      museum: 'Atlas das Aberturas',
    },
    quote:
      '“A Ruy López é a tortura espanhola: pressão sutil, profunda e duradoura.”',
    lore:
      'Estudada pelo padre espanhol Ruy López de Segura em 1561, esta abertura clássica testa o domínio estratégico de gerações de campeões. Com 3.Bb5, as brancas exercem pressão indireta sobre o centro e constroem planos de longo prazo.',
    attributes: [
      { label: 'Estratégia', value: 96 },
      { label: 'Tradição', value: 98 },
      { label: 'Controle', value: 94 },
    ],
    achievement: {
      id: 'ach-chess-ruy-lopez',
      title: 'Pressão Clássica',
      description: 'Acumule 60 minutos de estudo registrado em sessões.',
      hint: 'Complete 1 hora total de estudo no Ciclo ou na Trilha.',
      evaluate: (ctx) => ({
        current: getTotalStudiedMinutes(ctx),
        target: 60,
      }),
    },
  },
  {
    id: 'chess-queens-gambit',
    number: '#015',
    themeId: 'xadrez',
    categoryId: 'aberturas',
    name: 'Gambito da Dama',
    subtitle: 'Domínio Central e Elegância Clássica',
    rarity: 'rara',
    reference: '1.d4 d5 2.c4 · Código ECO D06–D69',
    imageUrl: './cards/chess/queens-gambit.jpg',
    artwork: {
      title: 'Oferta na Ala da Dama (2.c4)',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Manuscrito de Göttingen, 1490',
      museum: 'Atlas das Aberturas',
    },
    quote:
      '“Oferecer o peão de c4 é um convite elegante pelo domínio do centro.”',
    lore:
      'Uma das aberturas mais antigas e respeitadas do xadrez. Ao oferecer temporariamente o peão lateral em c4, as brancas desafiam o ponto central d5 e lutam por espaço, desenvolvimento harmonioso e iniciativa duradoura.',
    attributes: [
      { label: 'Centro', value: 95 },
      { label: 'Solidez', value: 94 },
      { label: 'Elegância', value: 95 },
    ],
    achievement: {
      id: 'ach-chess-queens-gambit',
      title: 'Gambito Aceito',
      description: 'Conclua 5 tópicos de conteúdo em suas trilhas de estudo.',
      hint: 'Altere o status de 5 conteúdos para Concluído na Trilha.',
      evaluate: (ctx) => ({
        current: getCompletedContentsCount(ctx),
        target: 5,
      }),
    },
  },
  {
    id: 'chess-french-defense',
    number: '#016',
    themeId: 'xadrez',
    categoryId: 'aberturas',
    name: 'Defesa Francesa',
    subtitle: 'Muralha de Peões e Contra-Golpe',
    rarity: 'comum',
    reference: '1.e4 e6 · Código ECO C00–C19',
    imageUrl: './cards/chess/french-defense.jpg',
    artwork: {
      title: 'A Cadeia de Peões (1.e4 e6)',
      artist: 'Coleção Ilustrada TotalControle',
      year: 'Paris, 1834',
      museum: 'Atlas das Aberturas',
    },
    quote:
      '“Primeiro erga a fortaleza; depois, golpeie a base da cadeia com ...c5.”',
    lore:
      'Batizada após o célebre match por correspondência entre Londres e Paris em 1834, a Defesa Francesa constrói uma sólida estrutura em e6 e d5 para absorver o impacto inicial das brancas e contra-atacar o centro com precisão.',
    attributes: [
      { label: 'Estrutura', value: 95 },
      { label: 'Resiliência', value: 94 },
      { label: 'Contra-Golpe', value: 91 },
    ],
    achievement: {
      id: 'ach-chess-french',
      title: 'Fortaleza Parisiense',
      description: 'Conclua sua primeira sessão de estudo no TotalControle.',
      hint: 'Inicie e finalize uma sessão no Ciclo de Estudos ou na Trilha.',
      evaluate: (ctx) => ({
        current: ctx.sessions.length,
        target: 1,
      }),
    },
  },
];
