/* ==========================================================================
   2027 Suggested Indian Festivals & Public Holidays (Editable, Non-Official)
   ========================================================================== */

export const SUGGESTED_2027_HOLIDAYS = [
  { id: 'hol_2027_01_01', date: '2027-01-01', title: "New Year's Day", category: 'holiday', color: '#D9B5B5' },
  { id: 'hol_2027_01_14', date: '2027-01-14', title: 'Makar Sankranti / Pongal', category: 'festival', color: '#E0A97B' },
  { id: 'hol_2027_01_26', date: '2027-01-26', title: 'Republic Day', category: 'holiday', color: '#7F9670' },
  { id: 'hol_2027_03_06', date: '2027-03-06', title: 'Maha Shivaratri', category: 'festival', color: '#94B2C7' },
  { id: 'hol_2027_03_22', date: '2027-03-22', title: 'Holi', category: 'festival', color: '#D48A94' },
  { id: 'hol_2027_03_26', date: '2027-03-26', title: 'Good Friday', category: 'holiday', color: '#9A8280' },
  { id: 'hol_2027_04_08', date: '2027-04-08', title: 'Ugadi / Gudi Padwa', category: 'festival', color: '#E0A97B' },
  { id: 'hol_2027_04_15', date: '2027-04-15', title: 'Rama Navami', category: 'festival', color: '#E0A97B' },
  { id: 'hol_2027_05_20', date: '2027-05-20', title: 'Buddha Purnima', category: 'festival', color: '#B8C7AC' },
  { id: 'hol_2027_08_15', date: '2027-08-15', title: 'Independence Day', category: 'holiday', color: '#7F9670' },
  { id: 'hol_2027_08_17', date: '2027-08-17', title: 'Raksha Bandhan', category: 'festival', color: '#D48A94' },
  { id: 'hol_2027_08_25', date: '2027-08-25', title: 'Janmashtami', category: 'festival', color: '#94B2C7' },
  { id: 'hol_2027_09_04', date: '2027-09-04', title: 'Ganesh Chaturthi', category: 'festival', color: '#E0A97B' },
  { id: 'hol_2027_10_02', date: '2027-10-02', title: 'Gandhi Jayanti', category: 'holiday', color: '#7F9670' },
  { id: 'hol_2027_10_10', date: '2027-10-10', title: 'Dussehra / Vijayadashami', category: 'festival', color: '#E0A97B' },
  { id: 'hol_2027_10_29', date: '2027-10-29', title: 'Diwali / Deepavali', category: 'festival', color: '#D9A760' },
  { id: 'hol_2027_11_14', date: '2027-11-14', title: 'Guru Nanak Jayanti', category: 'festival', color: '#94B2C7' },
  { id: 'hol_2027_12_25', date: '2027-12-25', title: 'Christmas Day', category: 'holiday', color: '#7F9670' }
].map((h) => ({
  ...h,
  allDay: true,
  startTime: '',
  endTime: '',
  recurrence: 'none',
  isSuggested: true,
  description: 'Suggested Indian festival / holiday date (editable, not an official government declaration).'
}));
