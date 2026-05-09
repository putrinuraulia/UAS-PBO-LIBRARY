export type ItemCategory = "book" | "magazine" | "digital";

export type MemberStats = {
  memberId: string;
  name: string;
  totalBorrowed: number;
  activeLoans: number;
  totalFine: number;
};

export type CatalogSummary = {
  total: number;
  byCategory: Map<ItemCategory, number>;
};

export class Member {
  constructor(
    public memberId: string,
    public name: string,
    public email: string
  ) {}
}

export abstract class LibraryItem {
  constructor(
    public itemId: string,
    public title: string,
    public year: number
  ) {}

  // Method yang dipakai oleh test
  getCategory(): ItemCategory {
    return this.category();
  }

  abstract category(): ItemCategory;
  abstract isBorrowable(): boolean;
  abstract isAvailable(): boolean;
  abstract borrow(): void;
  abstract returnItem(): void;
}

export class Book extends LibraryItem {
  public availableCopies: number;

  constructor(
    itemId: string,
    title: string,
    year: number,
    public author: string,
    public totalCopies: number
  ) {
    super(itemId, title, year);
    this.availableCopies = totalCopies;
  }

  category(): ItemCategory {
    return "book";
  }

  isBorrowable(): boolean {
    return true;
  }

  isAvailable(): boolean {
    return this.availableCopies > 0;
  }

  borrow(): void {
    if (!this.isAvailable()) {
      throw new Error("Item tidak tersedia, stok habis.");
    }
    this.availableCopies--;
  }

  returnItem(): void {
    if (this.availableCopies < this.totalCopies) {
      this.availableCopies++;
    }
  }
}

export class Magazine extends LibraryItem {
  private available = true;

  constructor(
    itemId: string,
    title: string,
    year: number,
    public edition: string,
    public publisher: string
  ) {
    super(itemId, title, year);
  }

  category(): ItemCategory {
    return "magazine";
  }

  isBorrowable(): boolean {
    return true;
  }

  isAvailable(): boolean {
    return this.available;
  }

  borrow(): void {
    if (!this.available) {
      throw new Error("Item tidak tersedia, stok habis.");
    }
    this.available = false;
  }

  returnItem(): void {
    this.available = true;
  }
}

export class DigitalBook extends LibraryItem {
  constructor(
    itemId: string,
    title: string,
    year: number,
    public author: string,
    public url: string
  ) {
    super(itemId, title, year);
  }

  category(): ItemCategory {
    return "digital";
  }

  isBorrowable(): boolean {
    return false;
  }

  isAvailable(): boolean {
    return true;
  }

  borrow(): void {
    throw new Error(
      "Item ini tidak dapat dipinjam. Buku digital dapat diakses langsung tanpa peminjaman."
    );
  }

  returnItem(): void {
    // no-op
  }
}

export class LoanRecord {
  public returnDate?: Date;
  public fine = 0;

  constructor(
    public loanId: string,
    public memberId: string,
    public itemId: string,
    public borrowDate: Date
  ) {}

  get isReturned(): boolean {
    return this.returnDate !== undefined;
  }
}

export class Library {
  private items = new Map<string, LibraryItem>();
  private members = new Map<string, Member>();
  private loans: LoanRecord[] = [];
  private loanCounter = 1;

  constructor(public name: string) {}

  addItem(item: LibraryItem): void {
    if (this.items.has(item.itemId)) {
      throw new Error(`Item dengan ID '${item.itemId}' sudah ada.`);
    }
    this.items.set(item.itemId, item);
  }

  registerMember(member: Member): void {
    if (this.members.has(member.memberId)) {
      throw new Error(`Anggota dengan ID '${member.memberId}' sudah terdaftar.`);
    }
    this.members.set(member.memberId, member);
  }

  findItem(itemId: string): LibraryItem | undefined {
    return this.items.get(itemId);
  }

  findMember(memberId: string): Member | undefined {
    return this.members.get(memberId);
  }

  searchItems(keyword: string, category?: ItemCategory): LibraryItem[] {
    const lower = keyword.toLowerCase();

    return Array.from(this.items.values()).filter((item) => {
      const matchKeyword = item.title.toLowerCase().includes(lower);
      const matchCategory = !category || item.getCategory() === category;
      return matchKeyword && matchCategory;
    });
  }

  getCatalogSummary(): CatalogSummary {
    const byCategory = new Map<ItemCategory, number>([
      ["book", 0],
      ["magazine", 0],
      ["digital", 0],
    ]);

    for (const item of this.items.values()) {
      byCategory.set(
        item.getCategory(),
        (byCategory.get(item.getCategory()) || 0) + 1
      );
    }

    return {
      total: this.items.size,
      byCategory,
    };
  }

  borrowItem(
    memberId: string,
    itemId: string,
    borrowDate: Date = new Date()
  ): LoanRecord {
    const member = this.findMember(memberId);
    if (!member) {
      throw new Error(`Anggota dengan ID '${memberId}' tidak ditemukan.`);
    }

    const item = this.findItem(itemId);
    if (!item) {
      throw new Error(`Item dengan ID '${itemId}' tidak ditemukan.`);
    }

    const activeLoans = this.loans.filter(
      (loan) => loan.memberId === memberId && !loan.isReturned
    );

    if (activeLoans.length >= 3) {
      throw new Error(
        "Tidak dapat meminjam, batas pinjam aktif (3 item) sudah tercapai."
      );
    }

    if (!item.isBorrowable()) {
      throw new Error(
        "Item ini tidak dapat dipinjam. Buku digital dapat diakses langsung tanpa peminjaman."
      );
    }

    if (!item.isAvailable()) {
      throw new Error("Item tidak tersedia, stok habis.");
    }

    item.borrow();

    const loan = new LoanRecord(
      this.generateLoanId(),
      memberId,
      itemId,
      borrowDate
    );

    this.loans.push(loan);
    return loan;
  }

  returnItem(
    memberId: string,
    itemId: string,
    dueDays = 7,
    ratePerDay = 1000
  ): LoanRecord {
    const loan = this.loans.find(
      (l) =>
        l.memberId === memberId &&
        l.itemId === itemId &&
        !l.isReturned
    );

    if (!loan) {
      throw new Error(
        "Anggota ini tidak memiliki pinjaman aktif untuk item tersebut."
      );
    }

    const item = this.findItem(itemId)!;
    item.returnItem();

    loan.returnDate = new Date();
    loan.fine = this.calculateFine(
      loan.borrowDate,
      dueDays,
      ratePerDay
    );

    return loan;
  }

  getActiveLoans(): LoanRecord[] {
    return this.loans.filter((loan) => !loan.isReturned);
  }

  getOverdueLoans(dueDays: number): LoanRecord[] {
    return this.getActiveLoans().filter(
      (loan) => this.calculateFine(loan.borrowDate, dueDays, 1) > 0
    );
  }

  getMemberStats(
    memberId: string,
    dueDays = 7,
    ratePerDay = 1000
  ): MemberStats {
    const member = this.findMember(memberId);
    if (!member) {
      throw new Error(`Anggota dengan ID '${memberId}' tidak ditemukan.`);
    }

    const memberLoans = this.loans.filter(
      (loan) => loan.memberId === memberId
    );

    const activeLoans = memberLoans.filter(
      (loan) => !loan.isReturned
    );

    const totalFine = activeLoans.reduce(
      (sum, loan) =>
        sum +
        this.calculateFine(
          loan.borrowDate,
          dueDays,
          ratePerDay
        ),
      0
    );

    return {
      memberId: member.memberId,
      name: member.name,
      totalBorrowed: memberLoans.length,
      activeLoans: activeLoans.length,
      totalFine,
    };
  }

  getMostBorrowedItems(limit: number): Array<{
    itemId: string;
    title: string;
    borrowCount: number;
  }> {
    const counts = new Map<string, number>();

    for (const loan of this.loans) {
      const item = this.findItem(loan.itemId);
      if (!item || item.getCategory() === "digital") continue;

      counts.set(loan.itemId, (counts.get(loan.itemId) || 0) + 1);
    }

    return Array.from(counts.entries())
      .map(([itemId, borrowCount]) => {
        const item = this.findItem(itemId)!;
        return {
          itemId,
          title: item.title,
          borrowCount,
        };
      })
      .sort((a, b) => b.borrowCount - a.borrowCount)
      .slice(0, limit);
  }

  getTotalFines(dueDays: number, ratePerDay: number): number {
    return this.getActiveLoans().reduce(
      (sum, loan) =>
        sum +
        this.calculateFine(
          loan.borrowDate,
          dueDays,
          ratePerDay
        ),
      0
    );
  }

  private generateLoanId(): string {
    const id = `LN-${this.loanCounter
      .toString()
      .padStart(4, "0")}`;
    this.loanCounter++;
    return id;
  }

  private calculateFine(
    borrowDate: Date,
    dueDays: number,
    ratePerDay: number
  ): number {
    const now = new Date();
    const msPerDay = 24 * 60 * 60 * 1000;
    const diffDays = Math.floor(
      (now.getTime() - borrowDate.getTime()) / msPerDay
    );

    const lateDays = Math.max(0, diffDays - dueDays);
    return lateDays * ratePerDay;
  }
}