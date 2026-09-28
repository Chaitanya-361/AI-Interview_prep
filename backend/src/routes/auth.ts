import { Router } from 'express';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';

const router = Router();

router.post('/register', async (req, res) => {
    try{
        const { email, password, name } = req.body;

        if (!email || !password || !name || typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ error: 'Email, name, password are required' });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await prisma.user.findUnique({
            where: { email: normalizedEmail }
        });

        if (existingUser) {
            return res.status(400).json({ error: 'User with this email already exists' });
        }

        const passwordHash = await argon2.hash(password);

        const user = await prisma.user.create({
            data: {
                email: normalizedEmail,
                name: typeof name === 'string' ? name.trim() : name,
                passwordHash
            }
        });

        const tokenSecret = process.env.JWT_SECRET || 'fallback-secret';

        const accessToken = jwt.sign(
            { sub: user.id, role: user.role },
            tokenSecret,
            { expiresIn: '7d' }
        );

        return res.status(201).json({
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role
            },
            accessToken,
        });

    } catch(error: any) {
        console.error('Registration Error:', error);
        if (error?.code === 'ECONNREFUSED' || error?.message?.includes('ECONNREFUSED')) {
            return res.status(503).json({
                error: 'Database connection failed. Please ensure PostgreSQL (Docker container) is running on port 5432.'
            });
        }
        return res.status(500).json({ error: error.message || 'Internal server error' });
    }
});

router.post('/login', async (req, res) => {
    try{
        const { email, password } = req.body;

        if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail }
        });

        if (!user || !user.passwordHash) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const isValidPassword = await argon2.verify(user.passwordHash, password);

        if (!isValidPassword) { 
            return res.status(401).json({ error: 'Invalid credentials' }); 
        }

        const tokenSecret = process.env.JWT_SECRET || 'fallback-secret';

        const accessToken = jwt.sign(
            { sub: user.id, role: user.role },
            tokenSecret,
            { expiresIn: '7d' }
        );

        return res.status(200).json({
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
            },
            accessToken,
        });

    } catch(error: any) {
        console.error('Login Error:', error);
        if (error?.code === 'ECONNREFUSED' || error?.message?.includes('ECONNREFUSED')) {
            return res.status(503).json({
                error: 'Database connection failed. Please ensure PostgreSQL (Docker container) is running on port 5432.'
            });
        }
        return res.status(500).json({ error: error.message || 'Internal server error' });
    }
});

export default router;