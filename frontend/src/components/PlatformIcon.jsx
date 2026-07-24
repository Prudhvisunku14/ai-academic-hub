import React from 'react';
import {
  Github,
  Linkedin,
  Youtube,
  BookOpen,
  FileText,
  Trophy,
  Globe,
  Terminal,
  Newspaper,
  BookMarked,
  Instagram,
  FileCode,
  HardDrive,
  FileSpreadsheet,
  GraduationCap,
  Code2,
  Bookmark
} from 'lucide-react';

export default function PlatformIcon({ category, className = "h-5 w-5" }) {
  switch (category) {
    case 'GitHub':
      return <Github className={`${className} text-slate-800`} />;
    case 'LinkedIn':
      return <Linkedin className={`${className} text-[#0A66C2]`} />;
    case 'YouTube':
      return <Youtube className={`${className} text-[#FF0000]`} />;
    case 'Instagram':
      return <Instagram className={`${className} text-[#E4405F]`} />;
    case 'LeetCode':
      return <Terminal className={`${className} text-[#FFA116]`} />;
    case 'GeeksforGeeks':
      return <BookMarked className={`${className} text-[#2F8D46]`} />;
    case 'Codeforces':
      return <Trophy className={`${className} text-[#3182CE]`} />;
    case 'HackerRank':
      return <Code2 className={`${className} text-[#2EC866]`} />;
    case 'PDF Notes':
    case 'Local PDF Upload':
      return <FileText className={`${className} text-[#DC2626]`} />;
    case 'Research Papers (PDF)':
      return <GraduationCap className={`${className} text-[#9333EA]`} />;
    case 'DOCX Notes':
      return <FileSpreadsheet className={`${className} text-[#2563EB]`} />;
    case 'Markdown Files':
      return <FileCode className={`${className} text-[#475569]`} />;
    case 'Google Drive Links':
      return <HardDrive className={`${className} text-[#4F46E5]`} />;
    case 'Notion Pages':
      return <Bookmark className={`${className} text-[#111827]`} />;
    case 'Medium Articles':
      return <Newspaper className={`${className} text-[#D97706]`} />;
    case 'Documentation':
      return <FileText className={`${className} text-[#2563EB]`} />;
    case 'Blog/Article':
      return <Newspaper className={`${className} text-[#475569]`} />;
    case 'Notes':
      return <BookOpen className={`${className} text-[#D97706]`} />;
    default:
      return <Globe className={`${className} text-[#64748B]`} />;
  }
}
