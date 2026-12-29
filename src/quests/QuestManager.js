
const QuestManager = {

  // ==================================================
  // INICJALIZACJA SYSTEMU ZADAŃ
  // ==================================================

  inicjalizujQuestManager(definicje = {}) {
    this.questDefinicje = definicje;
    this.questAktywne = {};
    this.questUkonczone = [];
    
    console.log('System zadań Ardei uruchomiony.');
  },

  // ==================================================
  // PRZYJMOWANIE ZADANIA
  // ==================================================

  przyjmijZadanie(id) {

    const definicja = this.questDefinicje[id];

    if (!definicja) {
      console.warn('Nie znaleziono zadania:', id);
      return false;
    }

    if (this.questAktywne[id]) {
      console.log('To zadanie jest już aktywne.');
      return false;
    }

    if (this.questUkonczone.includes(id)) {
      console.log('To zadanie zostało już ukończone.');
      return false;
    }

    const cele = (definicja.cele || []).map(cel => ({
      id: cel.id,
      nazwa: cel.nazwa,
      wymagane: cel.wymagane,
      postep: 0
    }));

    this.questAktywne[id] = {
      id,
      nazwa: definicja.nazwa,
      opis: definicja.opis || '',
      cele,
      status: 'aktywne'
    };

    console.log('Przyjęto zadanie:', definicja.nazwa);

    return true;
  },

  // ==================================================
  // AKTUALIZACJA POSTĘPU
  // ==================================================

  dodajPostepZadania(idZadania, idCelu, ilosc = 1) {

    const zadanie = this.questAktywne[idZadania];

    if (!zadanie || zadanie.status !== 'aktywne') {
      return false;
    }

    const cel = zadanie.cele.find(c => c.id === idCelu);

    if (!cel) {
      return false;
    }

    cel.postep = Math.min(
      cel.postep + ilosc,
      cel.wymagane
    );

    console.log(
      'Postęp zadania:',
      zadanie.nazwa,
      cel.nazwa,
      cel.postep + '/' + cel.wymagane
    );

    if (this.czyZadanieGotowe(idZadania)) {
      zadanie.status = 'gotowe';
      console.log('Zadanie gotowe do oddania:', zadanie.nazwa);
    }

    return true;
  },

  // ==================================================
  // SPRAWDZANIE POSTĘPU
  // ==================================================

  czyZadanieGotowe(id) {

    const zadanie = this.questAktywne[id];

    if (!zadanie) return false;

    return zadanie.cele.every(
      cel => cel.postep >= cel.wymagane
    );
  },

  pobierzZadanie(id) {
    return this.questAktywne[id] || null;
  },

  pobierzAktywneZadania() {
    return Object.values(this.questAktywne);
  },

  // ==================================================
  // KOŃCZENIE ZADANIA
  // ==================================================

  zakonczZadanie(id) {

    const zadanie = this.questAktywne[id];

    if (!zadanie || !this.czyZadanieGotowe(id)) {
      console.log('Nie można jeszcze zakończyć zadania.');
      return false;
    }

    zadanie.status = 'ukonczone';

    this.questUkonczone.push(id);

    delete this.questAktywne[id];

    console.log('Ukończono zadanie:', zadanie.nazwa);

    return true;
  },

  // ==================================================
  // SPRAWDZANIE UKOŃCZONYCH ZADAŃ
  // ==================================================

  czyZadanieUkonczone(id) {
    return this.questUkonczone.includes(id);
  }

};

export default QuestManager;
