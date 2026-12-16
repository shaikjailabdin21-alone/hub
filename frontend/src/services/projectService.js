import api, { extractErrorMessage } from './api';

const SAMPLE_TITLES = [
  'Campus Pulse — Student Collaboration Hub',
  'IntelliHealth — AI Disease Risk Predictor',
  'FinTrack — Smart Personal Finance Tracker',
  'Hub Learning Website — Full Stack Platform',
  'Atmospheric Weather Intelligence Station',
];
const SAMPLE_IDS = ['proj-1', 'proj-2', 'proj-3', 'proj-4', 'proj-5'];

const filterOutSamples = (list) => {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (p) => !SAMPLE_IDS.includes(p._id) && !SAMPLE_TITLES.includes(p.title)
  );
};

export const getProjects = async (params = {}) => {
  try {
    const response = await api.get('/projects', { params });
    return filterOutSamples(response.data?.data || []);
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load projects.'));
  }
};

export const getProjectById = async (id) => {
  try {
    const response = await api.get(`/projects/${encodeURIComponent(id)}`);
    return response.data?.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to load project details.'));
  }
};

export const createProject = async (projectData) => {
  try {
    const response = await api.post('/projects', projectData);
    return response.data?.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to create project.'));
  }
};

export const updateProject = async (id, projectData) => {
  try {
    const response = await api.put(`/projects/${encodeURIComponent(id)}`, projectData);
    return response.data?.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to update project.'));
  }
};

export const deleteProject = async (id) => {
  try {
    const response = await api.delete(`/projects/${encodeURIComponent(id)}`);
    return response.data;
  } catch (error) {
    throw new Error(extractErrorMessage(error, 'Failed to delete project.'));
  }
};

export default {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
};
