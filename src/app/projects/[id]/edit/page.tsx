'use client';
import { useParams } from 'next/navigation';
import { ProjectWizard } from '@/components/ProjectWizard';
export default function Page() { const { id } = useParams<{ id: string }>(); return <ProjectWizard projectId={id} />; }
