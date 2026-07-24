export const CATEGORIES = [
  'GitHub',
  'LinkedIn',
  'GeeksforGeeks',
  'LeetCode',
  'Codeforces',
  'YouTube',
  'Instagram',
  'PDF Notes',
  'Local PDF Upload',
  'DOCX Notes',
  'Markdown Files',
  'Google Drive Links',
  'Notion Pages',
  'Medium Articles',
  'Research Papers (PDF)',
  'HackerRank',
  'Documentation',
  'Blog/Article',
  'Notes',
  'Other',
];

export const BACKEND_CATEGORY_MAP = {
  GitHub: 'GitHub',
  LinkedIn: 'LinkedIn',
  GeeksforGeeks: 'GeeksforGeeks',
  LeetCode: 'LeetCode',
  Codeforces: 'Codeforces',
  YouTube: 'YouTube',
  Instagram: 'Other',
  'PDF Notes': 'Notes',
  'Local PDF Upload': 'Notes',
  'DOCX Notes': 'Notes',
  'Markdown Files': 'Notes',
  'Google Drive Links': 'Documentation',
  'Notion Pages': 'Documentation',
  'Medium Articles': 'Blog/Article',
  'Research Papers (PDF)': 'Documentation',
  HackerRank: 'Other',
  Documentation: 'Documentation',
  'Blog/Article': 'Blog/Article',
  Notes: 'Notes',
  Other: 'Other',
};

export const CATEGORY_COLORS = {
  GitHub: 'bg-[#efeeec] text-[#31302e]',
  LinkedIn: 'bg-[#d3e5ef] text-[#0075de]',
  GeeksforGeeks: 'bg-[#dbedd1] text-[#447c39]',
  LeetCode: 'bg-[#fbeeb8] text-[#664700]',
  Codeforces: 'bg-[#ffe2dd] text-[#a8442e]',
  YouTube: 'bg-[#ffe2dd] text-[#a8442e]',
  Instagram: 'bg-[#fce7f3] text-[#be185d]',
  'PDF Notes': 'bg-[#fee2e2] text-[#991b1b]',
  'Local PDF Upload': 'bg-[#fee2e2] text-[#991b1b]',
  'DOCX Notes': 'bg-[#dbeafe] text-[#1e40af]',
  'Markdown Files': 'bg-[#f3f4f6] text-[#1f2937]',
  'Google Drive Links': 'bg-[#e0e7ff] text-[#3730a3]',
  'Notion Pages': 'bg-[#f3f4f6] text-[#111827]',
  'Medium Articles': 'bg-[#fef3c7] text-[#92400e]',
  'Research Papers (PDF)': 'bg-[#fae8ff] text-[#86198f]',
  HackerRank: 'bg-[#dcfce7] text-[#15803d]',
  Documentation: 'bg-[#d3e5ef] text-[#0075de]',
  'Blog/Article': 'bg-[#efeeec] text-[#615d59]',
  Notes: 'bg-[#fbeeb8] text-[#664700]',
  Other: 'bg-[#efeeec] text-[#615d59]',
};

export const detectPlatformFromUrl = (url) => {
  if (!url || typeof url !== 'string') return null;
  const lowerUrl = url.toLowerCase().trim();

  if (lowerUrl.includes('github.com')) return 'GitHub';
  if (lowerUrl.includes('linkedin.com')) return 'LinkedIn';
  if (lowerUrl.includes('instagram.com')) return 'Instagram';
  if (lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be')) return 'YouTube';
  if (lowerUrl.includes('geeksforgeeks.org')) return 'GeeksforGeeks';
  if (lowerUrl.includes('leetcode.com')) return 'LeetCode';
  if (lowerUrl.includes('codeforces.com')) return 'Codeforces';
  if (lowerUrl.includes('hackerrank.com')) return 'HackerRank';
  if (lowerUrl.includes('medium.com')) return 'Medium Articles';
  if (lowerUrl.includes('notion.so') || lowerUrl.includes('notion.site')) return 'Notion Pages';
  if (lowerUrl.includes('drive.google.com') || lowerUrl.includes('docs.google.com')) return 'Google Drive Links';
  if (lowerUrl.endsWith('.pdf')) return 'PDF Notes';
  if (lowerUrl.endsWith('.docx') || lowerUrl.endsWith('.doc')) return 'DOCX Notes';
  if (lowerUrl.endsWith('.md')) return 'Markdown Files';

  return null;
};

export const DEFAULT_COLLECTIONS = [
  'Operating Systems',
  'DBMS',
  'AI & ML',
  'DSA',
  'Placements',
  'Web Development',
  'Semester 6',
  'Research Papers',
];

export const FIELDS_OF_STUDY = [
  'Computer Science',
  'AI / Machine Learning',
  'Data Science',
  'Electronics & Communication',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Mathematics & Computing',
  'Civil Engineering',
  'Other',
];

export const ACADEMIC_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Graduate / Alum'];

export const INTEREST_TOPICS = [
  'DSA',
  'AI/ML',
  'Web Development',
  'Competitive Programming',
  'Data Science',
  'System Design',
  'Resume & Prep',
  'Placements',
  'Research',
];
